package sys.paymentgatewayservice.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import sys.paymentgatewayservice.exception.PaymentProcessingException;
import sys.paymentgatewayservice.model.Payment;
import sys.paymentgatewayservice.repository.PaymentRepository;
import sys.paymentgatewayservice.service.dto.ConversionRequestDTO;
import sys.paymentgatewayservice.service.dto.ConversionResponseDTO;
import sys.paymentgatewayservice.service.dto.PaymentRequestDTO;
import sys.paymentgatewayservice.service.dto.PaymentResponseDTO;
import sys.paymentgatewayservice.service.dto.PagedPaymentsResponseDTO;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

@Service
@Slf4j
@RequiredArgsConstructor
public class PaymentService {

    private final PaymentRepository paymentRepository;
    private final RestClient affiliateRestClient;
    private final RestClient campaignRestClient;
    private final RestClient conversionRestClient;
    private final PaymentProviderService paymentProviderService;
    private final WebSocketNotificationService notificationService;
    private final PaypalClient paypalClient;

    @Transactional
    public PaymentResponseDTO processPayment(PaymentRequestDTO request) {
        // Check idempotency
        if (paymentRepository.findByIdempotencyKey(request.getIdempotencyKey()).isPresent()) {
            throw new PaymentProcessingException("Duplicate payment request");
        }

        // Validate affiliate and campaign (skip for failure recordings to ensure they are logged)
        String paymentMethod = request.getPaymentMethod();
        boolean isFailureRecording = paymentMethod != null && (paymentMethod.endsWith("_DECLINED") || paymentMethod.endsWith("_FAILED"));
        
        if (!isFailureRecording) {
            validateAffiliate(request.getAffiliateId());
            validateCampaign(request.getCampaignId());
        }

        // Build payment entity
        Payment payment = Payment.builder()
                .idempotencyKey(request.getIdempotencyKey())
                .affiliateId(request.getAffiliateId())
                .campaignId(request.getCampaignId())
                .productId(request.getProductId())
                .conversionId(request.getConversionId())
                .amount(request.getAmount())
                .currency(request.getCurrency())
                .paymentMethod(request.getPaymentMethod())
                .gatewayReference(request.getGatewayReference())
                .status(Payment.PaymentStatus.PENDING)
                .build();

        Payment saved = paymentRepository.save(payment);
        log.info("Payment created: {}", saved.getId());

        try {
            // Process with gateway
            saved.setStatus(Payment.PaymentStatus.PROCESSING);
            paymentRepository.save(saved);

            PaymentProviderService.PaymentResult result = paymentProviderService.processWithGateway(saved);

            if (result.success()) {
                saved.setStatus(Payment.PaymentStatus.COMPLETED);
                saved.setGatewayReference(result.gatewayReference());
                saved.setProcessedAt(LocalDateTime.now());

                // Calculate commission (e.g., 10%)
                BigDecimal commission = saved.getAmount().multiply(new BigDecimal("0.10"));
                saved.setCommission(commission);

                Payment completed = paymentRepository.save(saved);

                // Fire-and-forget: attempt to record the conversion without blocking the payment
                attemptToRecordConversion(completed);

                // Send WebSocket notification
                notificationService.notifyAffiliateOfPayment(saved.getAffiliateId(), completed);

                log.info("Payment completed: {}", completed.getId());
                return toResponseDTO(completed);
            } else {
                saved.setStatus(Payment.PaymentStatus.FAILED);
                saved.setFailureReason(result.errorMessage());
                Payment failed = paymentRepository.save(saved);

                // Notify affiliate of failure (updates live feed & notification bell)
                notificationService.notifyAffiliateOfPayment(failed.getAffiliateId(), failed);

                // Notify admin of failure
                notificationService.notifyAdminOfFailure(failed, result.errorMessage());

                log.warn("Payment failed and recorded: {}", failed.getId());
                return toResponseDTO(failed);
            }

        } catch (Exception e) {
            saved.setStatus(Payment.PaymentStatus.FAILED);
            saved.setFailureReason(e.getMessage());
            Payment failed = paymentRepository.save(saved);

            // Notify affiliate of failure (updates live feed & notification bell)
            notificationService.notifyAffiliateOfPayment(failed.getAffiliateId(), failed);

            // Notify admin of failure
            notificationService.notifyAdminOfFailure(failed, e.getMessage());

            log.error("Payment failed with exception and recorded: {}", e.getMessage());
            return toResponseDTO(failed);
        }
    }

    public PaymentResponseDTO getPaymentById(Long id) {
        Payment payment = paymentRepository.findById(id)
                .orElseThrow(() -> new PaymentProcessingException("Payment not found: " + id));
        return toResponseDTO(payment);
    }

    public List<PaymentResponseDTO> getAllPayments() {
        return paymentRepository.findAll().stream()
                .map(this::toResponseDTO)
                .collect(Collectors.toList());
    }

    public PagedPaymentsResponseDTO getAllPaymentsPaged(int page, int size) {
        org.springframework.data.domain.Pageable pageable = 
            org.springframework.data.domain.PageRequest.of(page, size, org.springframework.data.domain.Sort.by("id").descending());
        org.springframework.data.domain.Page<Payment> paymentPage = paymentRepository.findAll(pageable);
        
        List<PaymentResponseDTO> items = paymentPage.getContent().stream()
                .map(this::toResponseDTO)
                .collect(Collectors.toList());
                
        return PagedPaymentsResponseDTO.builder()
                .items(items)
                .totalElements(paymentPage.getTotalElements())
                .totalPages(paymentPage.getTotalPages())
                .build();
    }

    public List<PaymentResponseDTO> getPaymentsByAffiliateId(Long affiliateId) {
        return paymentRepository.findByAffiliateId(affiliateId).stream()
                .map(this::toResponseDTO)
                .collect(Collectors.toList());
    }

    @Transactional
    public PaymentResponseDTO refundPayment(Long id) {
        Payment payment = paymentRepository.findById(id)
                .orElseThrow(() -> new PaymentProcessingException("Payment not found: " + id));

        if (payment.getStatus() != Payment.PaymentStatus.COMPLETED) {
            throw new PaymentProcessingException("Can only refund completed payments");
        }

        payment.setStatus(Payment.PaymentStatus.REFUNDED);
        payment.setUpdatedAt(LocalDateTime.now());

        Payment refunded = paymentRepository.save(payment);
        log.info("Payment refunded: {}", id);

        // Notify affiliate of refund
        notificationService.notifyAffiliateOfPayment(payment.getAffiliateId(), refunded);

        return toResponseDTO(refunded);
    }

    @Transactional
    public void markAsCompletedByGatewayReference(String gatewayReference) {
        log.info("Attempting to mark payment completed for reference: {}", gatewayReference);
        paymentRepository.findByGatewayReference(gatewayReference).ifPresentOrElse(payment -> {
            if (payment.getStatus() != Payment.PaymentStatus.COMPLETED) {
                payment.setStatus(Payment.PaymentStatus.COMPLETED);
                payment.setProcessedAt(LocalDateTime.now());
                
                // Recalculate commission if not set
                if (payment.getCommission() == null) {
                    payment.setCommission(payment.getAmount().multiply(new BigDecimal("0.10")));
                }
                
                Payment updated = paymentRepository.save(payment);
                log.info("Payment {} marked as COMPLETED via gateway reference", updated.getId());
                
                // Send WebSocket notification
                notificationService.notifyAffiliateOfPayment(updated.getAffiliateId(), updated);
            } else {
                log.info("Payment {} is already COMPLETED", payment.getId());
            }
        }, () -> log.warn("No payment found with gateway reference: {}", gatewayReference));
    }

    @Transactional
    public void markAsFailedByGatewayReference(String gatewayReference, String reason, java.math.BigDecimal amount, String currency) {
        log.info("Attempting to mark payment FAILED for reference: {}", gatewayReference);
        paymentRepository.findByGatewayReference(gatewayReference).ifPresentOrElse(payment -> {
            if (payment.getStatus() != Payment.PaymentStatus.FAILED) {
                payment.setStatus(Payment.PaymentStatus.FAILED);
                payment.setFailureReason(reason);
                payment.setUpdatedAt(LocalDateTime.now());
                
                Payment updated = paymentRepository.save(payment);
                log.warn("Payment {} marked as FAILED via gateway reference", updated.getId());
                
                // Send WebSocket notification to Live Feed
                notificationService.notifyAffiliateOfPayment(updated.getAffiliateId(), updated);
            }
        }, () -> {
            log.warn("No payment found with gateway reference: {}. Creating a new FAILED record.", gatewayReference);
            Payment newPayment = Payment.builder()
                    .idempotencyKey("wh-fail-" + gatewayReference + "-" + System.currentTimeMillis())
                    .affiliateId(1L)
                    .campaignId(1L)
                    .gatewayReference(gatewayReference)
                    .status(Payment.PaymentStatus.FAILED)
                    .failureReason(reason)
                    .amount(amount != null ? amount : java.math.BigDecimal.ZERO)
                    .currency(currency != null ? currency : "USD")
                    .paymentMethod("PAYPAL_WEBHOOK")
                    .createdAt(LocalDateTime.now())
                    .updatedAt(LocalDateTime.now())
                    .build();
            Payment saved = paymentRepository.save(newPayment);
            log.info("Created new FAILED payment record via webhook: {}", saved.getId());
            
            // Send WebSocket notification to Live Feed
            notificationService.notifyAffiliateOfPayment(null, saved);
        });
    }

    /**
     * Attempts to record an affiliate conversion for a completed payment.
     * This is a best-effort call — if the Conversion Service is down or returns an error,
     * we log a warning and move on. The payment is NOT rolled back.
     * A scheduled retry job (ConversionRetryJob) will recover any missed conversions.
     */
    public void attemptToRecordConversion(Payment payment) {
        if (payment.getProductId() == null || payment.getAffiliateId() == null || payment.getCampaignId() == null) {
            log.warn("Payment {} is missing productId/affiliateId/campaignId, skipping conversion recording.", payment.getId());
            return;
        }
        try {
            ConversionRequestDTO convReq = ConversionRequestDTO.builder()
                    .affiliateId(payment.getAffiliateId())
                    .campaignId(payment.getCampaignId())
                    .productId(payment.getProductId())
                    .saleAmount(payment.getAmount())
                    .build();

            ConversionResponseDTO convResp = conversionRestClient.post()
                    .uri("/api/conversions")
                    .body(convReq)
                    .retrieve()
                    .body(ConversionResponseDTO.class);

            if (convResp != null && convResp.getId() != null) {
                payment.setConversionId(convResp.getId());
                paymentRepository.save(payment);
                log.info("✅ Conversion {} recorded for Payment {}", convResp.getId(), payment.getId());
            }
        } catch (Exception e) {
            log.warn("⚠️ Conversion Service unavailable for Payment {}. Will retry later. Reason: {}",
                    payment.getId(), e.getMessage());
            // Do NOT rethrow — payment is already successful
        }
    }

    private void validateAffiliate(Long affiliateId) {
        try {
            affiliateRestClient.get()
                    .uri("/api/affiliate/{id}", affiliateId)
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception e) {
            throw new PaymentProcessingException("Invalid affiliate: " + affiliateId);
        }
    }

    private void validateCampaign(Long campaignId) {
        try {
            campaignRestClient.get()
                    .uri("/api/campaigns/{id}", campaignId)
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception e) {
            throw new PaymentProcessingException("Invalid campaign: " + campaignId);
        }
    }

    public java.util.Map<String, Object> createPaypalOrder(Double amount, String currency, String referenceId) {
        return paypalClient.createOrder(amount, currency, referenceId);
    }

    private PaymentResponseDTO toResponseDTO(Payment payment) {
        return PaymentResponseDTO.builder()
                .id(payment.getId())
                .idempotencyKey(payment.getIdempotencyKey())
                .affiliateId(payment.getAffiliateId())
                .campaignId(payment.getCampaignId())
                .productId(payment.getProductId())
                .conversionId(payment.getConversionId())
                .amount(payment.getAmount())
                .commission(payment.getCommission())
                .currency(payment.getCurrency())
                .status(payment.getStatus())
                .paymentMethod(payment.getPaymentMethod())
                .gatewayReference(payment.getGatewayReference())
                .failureReason(payment.getFailureReason())
                .processedAt(payment.getProcessedAt())
                .createdAt(payment.getCreatedAt())
                .updatedAt(payment.getUpdatedAt())
                .build();
    }
}
