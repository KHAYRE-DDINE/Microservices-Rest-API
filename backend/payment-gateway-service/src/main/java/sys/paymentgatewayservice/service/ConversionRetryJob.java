package sys.paymentgatewayservice.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import sys.paymentgatewayservice.model.Payment;
import sys.paymentgatewayservice.repository.PaymentRepository;

import java.util.List;

/**
 * Background job that periodically retries creating conversions for completed payments
 * whose conversion recording failed (e.g., because the Conversion Service was temporarily down).
 *
 * This ensures eventual consistency: even if the Conversion Service was unavailable during
 * checkout, the affiliate commission will be recorded as soon as the service recovers.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class ConversionRetryJob {

    private final PaymentRepository paymentRepository;
    private final PaymentService paymentService;

    /**
     * Runs every 60 seconds.
     * Finds all COMPLETED payments that still have no conversionId but have a productId
     * (meaning the conversion recording was skipped or failed during checkout).
     */
    @Scheduled(fixedDelay = 60000)
    public void retryMissingConversions() {
        List<Payment> pending = paymentRepository
                .findByStatusAndConversionIdIsNullAndProductIdIsNotNull(Payment.PaymentStatus.COMPLETED);

        if (pending.isEmpty()) {
            return;
        }

        log.info("?? ConversionRetryJob: found {} payment(s) without a conversion. Retrying...", pending.size());

        for (Payment payment : pending) {
            log.info("  ? Retrying conversion for Payment ID={}, affiliateId={}, productId={}",
                    payment.getId(), payment.getAffiliateId(), payment.getProductId());
            paymentService.attemptToRecordConversion(payment);
        }
    }
}
