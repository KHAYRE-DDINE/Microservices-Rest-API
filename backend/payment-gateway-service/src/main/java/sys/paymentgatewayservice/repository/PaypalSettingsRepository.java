package sys.paymentgatewayservice.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import sys.paymentgatewayservice.model.PaypalSettings;

@Repository
public interface PaypalSettingsRepository extends JpaRepository<PaypalSettings, String> {
}
