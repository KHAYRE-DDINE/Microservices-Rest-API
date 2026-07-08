package sys.paymentgatewayservice.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import sys.paymentgatewayservice.model.Payment;
import sys.paymentgatewayservice.model.Notification;
import sys.paymentgatewayservice.repository.NotificationRepository;
import sys.paymentgatewayservice.service.dto.PaymentNotificationDTO;
import sys.paymentgatewayservice.service.dto.AdminAlertDTO;
import java.time.LocalDateTime;

@Service
@Slf4j
@RequiredArgsConstructor
public class WebSocketNotificationService {

    private final SimpMessagingTemplate messagingTemplate;
    private final NotificationRepository notificationRepository;

    public void notifyAffiliateOfPayment(Long affiliateId, Payment payment) {
        String message = buildMessage(payment);
        String title = "Payment #" + payment.getId();
        
        // Save to database
        Notification dbNotification = Notification.builder()
                .affiliateId(affiliateId)
                .title(title)
                .message(message)
                .type("PAYMENT_UPDATE")
                .status(payment.getStatus().name())
                .paymentId(payment.getId())
                .build();
        notificationRepository.save(dbNotification);

        // Send via WebSocket
        String destination = "/topic/affiliate/" + affiliateId + "/payments";
        PaymentNotificationDTO notification = PaymentNotificationDTO.builder()
                .paymentId(payment.getId())
                .amount(payment.getAmount())
                .commission(payment.getCommission())
                .status(payment.getStatus())
                .currency(payment.getCurrency())
                .timestamp(payment.getProcessedAt() != null ? payment.getProcessedAt() : (payment.getCreatedAt() != null ? payment.getCreatedAt() : LocalDateTime.now()))
                .message(message)
                .build();

        messagingTemplate.convertAndSend(destination, notification);
        messagingTemplate.convertAndSend("/topic/payments", notification);
        log.info("WebSocket notification sent and saved for affiliate {}: {}", affiliateId, notification);
    }

    public void notifyAdminOfFailure(Payment payment, String reason) {
        String message = "Payment failed: " + reason;
        
        // Save to database
        Notification dbNotification = Notification.builder()
                .affiliateId(payment.getAffiliateId())
                .title("Payment Failed")
                .message(message)
                .type("PAYMENT_FAILED")
                .status("FAILED")
                .paymentId(payment.getId())
                .build();
        notificationRepository.save(dbNotification);

        // Send via WebSocket
        String destination = "/topic/admin/alerts";
        AdminAlertDTO alert = AdminAlertDTO.builder()
                .type("PAYMENT_FAILED")
                .paymentId(payment.getId())
                .affiliateId(payment.getAffiliateId())
                .amount(payment.getAmount())
                .reason(reason)
                .timestamp(payment.getUpdatedAt())
                .build();

        messagingTemplate.convertAndSend(destination, alert);
        log.warn("Admin alert sent and saved for failed payment {}: {}", payment.getId(), reason);
    }

    private String buildMessage(Payment payment) {
        return switch (payment.getStatus()) {
            case COMPLETED -> String.format("✅ Payment of $%.2f completed (Commission: $%.2f)",
                    payment.getAmount(), payment.getCommission());
            case FAILED -> String.format("❌ Payment of $%.2f failed: %s",
                    payment.getAmount(), payment.getFailureReason());
            case PROCESSING -> "⏳ Payment is being processed...";
            case REFUNDED -> String.format("🔄 Payment of $%.2f has been refunded", payment.getAmount());
            default -> "📝 Payment status updated: " + payment.getStatus();
        };
    }
}
