package sys.paymentgatewayservice.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import sys.paymentgatewayservice.service.PaymentService;
import sys.paymentgatewayservice.service.dto.PaymentRequestDTO;
import sys.paymentgatewayservice.service.dto.PaymentResponseDTO;

import java.util.List;

@RestController
@RequestMapping("/api/payments")
@RequiredArgsConstructor
@Slf4j
public class PaymentController {

    private final PaymentService paymentService;

    @PostMapping
    public ResponseEntity<PaymentResponseDTO> processPayment(@RequestBody @Valid PaymentRequestDTO request) {
        log.info("Processing payment for affiliate {}", request.getAffiliateId());
        PaymentResponseDTO response = paymentService.processPayment(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<PaymentResponseDTO> getPayment(@PathVariable Long id) {
        return ResponseEntity.ok(paymentService.getPaymentById(id));
    }

    @GetMapping
    public ResponseEntity<List<PaymentResponseDTO>> getAllPayments() {
        return ResponseEntity.ok(paymentService.getAllPayments());
    }

    @GetMapping("/paged")
    public ResponseEntity<sys.paymentgatewayservice.service.dto.PagedPaymentsResponseDTO> getPagedPayments(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        log.info("Fetching paged payments: page={}, size={}", page, size);
        return ResponseEntity.ok(paymentService.getAllPaymentsPaged(page, size));
    }

    @GetMapping("/affiliate/{affiliateId}")
    public ResponseEntity<List<PaymentResponseDTO>> getPaymentsByAffiliate(@PathVariable Long affiliateId) {
        return ResponseEntity.ok(paymentService.getPaymentsByAffiliateId(affiliateId));
    }

    @PostMapping("/{id}/refund")
    public ResponseEntity<PaymentResponseDTO> refundPayment(@PathVariable Long id) {
        return ResponseEntity.ok(paymentService.refundPayment(id));
    }

    @PostMapping("/paypal/create-order")
    public ResponseEntity<java.util.Map<String, Object>> createPaypalOrder(@RequestBody java.util.Map<String, Object> request) {
        log.info("Creating PayPal Order via server-side endpoint");
        try {
            Double amount = Double.valueOf(request.get("amount").toString());
            String currency = (String) request.getOrDefault("currency", "USD");
            String referenceId = (String) request.getOrDefault("referenceId", "ref-" + System.currentTimeMillis());
            
            java.util.Map<String, Object> response = paymentService.createPaypalOrder(amount, currency, referenceId);
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            log.error("Failed to create PayPal Order: {}", e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(java.util.Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/webhook")
    public ResponseEntity<Void> handlePaypalWebhook(@RequestBody java.util.Map<String, Object> payload) {
        log.info("🔔 Received PayPal Webhook Event!");
        
        try {
            String eventType = (String) payload.getOrDefault("event_type", "UNKNOWN");
            log.info("Webhook Event Type: {}", eventType);
            
            // Extract resource details if available
            java.util.Map<String, Object> resource = (java.util.Map<String, Object>) payload.get("resource");
            if (resource != null) {
                String resourceId = (String) resource.get("id");
                log.info("Resource ID (Gateway Reference): {}", resourceId);
                
                // Find the payment by gateway reference and update its status
                if ("PAYMENT.CAPTURE.COMPLETED".equals(eventType)) {
                    log.info("✅ Payment successfully completed via webhook for reference: {}", resourceId);
                    paymentService.markAsCompletedByGatewayReference(resourceId);
                } else if ("PAYMENT.CAPTURE.DECLINED".equals(eventType) || "PAYMENT.CAPTURE.FAILED".equals(eventType) || "PAYMENT.CAPTURE.DENIED".equals(eventType)) {
                    log.warn("❌ Payment failed/declined via webhook for reference: {}", resourceId);
                    
                    java.math.BigDecimal amount = null;
                    String currency = null;
                    try {
                        java.util.Map<String, Object> amountObj = (java.util.Map<String, Object>) resource.get("amount");
                        if (amountObj != null) {
                            amount = new java.math.BigDecimal((String) amountObj.get("value"));
                            currency = (String) amountObj.get("currency_code");
                        }
                    } catch (Exception e) {
                        log.warn("Could not extract amount from webhook resource: {}", e.getMessage());
                    }
                    
                    paymentService.markAsFailedByGatewayReference(resourceId, "Failed or Declined by PayPal Gateway (" + eventType + ")", amount, currency);
                }
            }
        } catch (Exception e) {
            log.error("Error processing PayPal Webhook", e);
        }

        return ResponseEntity.ok().build();
    }
}
