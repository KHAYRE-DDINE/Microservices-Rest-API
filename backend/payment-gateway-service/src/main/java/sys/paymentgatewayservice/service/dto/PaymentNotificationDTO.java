package sys.paymentgatewayservice.service.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import sys.paymentgatewayservice.model.Payment.PaymentStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentNotificationDTO {
    private Long paymentId;
    private BigDecimal amount;
    private BigDecimal commission;
    private PaymentStatus status;
    private String currency;
    private LocalDateTime timestamp;
    private String message;
}
