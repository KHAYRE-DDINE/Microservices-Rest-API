package sys.conversionservice.service.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import java.math.BigDecimal;
import java.time.LocalDate;

public record CampaignRefDTO(
    Long id,
    String name,
    BigDecimal commissionRate,
    Boolean active,
    @JsonFormat(pattern = "yyyy-MM-dd") LocalDate startDate,
    @JsonFormat(pattern = "yyyy-MM-dd") LocalDate endDate
) {}