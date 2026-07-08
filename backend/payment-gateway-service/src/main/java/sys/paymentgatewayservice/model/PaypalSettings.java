package sys.paymentgatewayservice.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Data;

import java.time.LocalDateTime;

@Entity
@Table(name = "paypal_settings")
@Data
public class PaypalSettings {

    @Id
    @Column(length = 30)
    private String provider = "PAYPAL";

    @Column(nullable = false, length = 512)
    private String clientId;

    @Column(nullable = false, length = 20)
    private String environment = "sandbox";

    @Column(nullable = false, length = 512)
    private String secretKey;

    @Column(length = 255)
    private String webhookId;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
