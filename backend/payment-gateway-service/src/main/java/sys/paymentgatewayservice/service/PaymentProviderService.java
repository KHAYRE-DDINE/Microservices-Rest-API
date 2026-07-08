package sys.paymentgatewayservice.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import sys.paymentgatewayservice.model.Payment;

import java.util.UUID;

@Service
@Slf4j
public class PaymentProviderService {

    public record PaymentResult(boolean success, String gatewayReference, String errorMessage) {}

    public PaymentResult processWithGateway(Payment payment) {
        log.info("Processing payment via gateway: {} for amount {}", payment.getPaymentMethod(), payment.getAmount());
        
        // Return success or failure based on the payment method string, or generate a fake success response
        if (payment.getPaymentMethod().endsWith("_DECLINED")) {
            return new PaymentResult(false, null, "Card declined by provider");
        } else if (payment.getPaymentMethod().endsWith("_FAILED")) {
            return new PaymentResult(false, null, "Processing error at gateway");
        }
        
        // For standard processing (e.g., if just PAYPAL or CREDIT_CARD)
        String gatewayRef = payment.getGatewayReference() != null ? payment.getGatewayReference() : "pay-" + UUID.randomUUID().toString().substring(0, 8);
        return new PaymentResult(true, gatewayRef, null);
    }
}
