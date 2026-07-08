package sys.paymentgatewayservice.service.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PagedPaymentsResponseDTO {
    private List<PaymentResponseDTO> items;
    private long totalElements;
    private int totalPages;
}
