package sys.paymentgatewayservice.service.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ConversionResponseDTO {
    private Long id;
    private Long affiliateId;
    private Long campaignId;
    private Long productId;
    private String status;
}
