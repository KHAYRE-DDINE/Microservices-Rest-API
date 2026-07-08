package sys.paymentgatewayservice.service.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminAlertDTO {
    private String type;
    private Long paymentId;
    private Long affiliateId;
    private BigDecimal amount;
    private String reason;
    private LocalDateTime timestamp;
}
