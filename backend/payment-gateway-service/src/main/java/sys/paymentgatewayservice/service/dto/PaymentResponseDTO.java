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
public class PaymentResponseDTO {
    private Long id;
    private String idempotencyKey;
    private Long affiliateId;
    private Long campaignId;
    private Long productId;
    private Long conversionId;
    private BigDecimal amount;
    private BigDecimal commission;
    private String currency;
    private PaymentStatus status;
    private String paymentMethod;
    private String gatewayReference;
    private String failureReason;
    private LocalDateTime processedAt;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
