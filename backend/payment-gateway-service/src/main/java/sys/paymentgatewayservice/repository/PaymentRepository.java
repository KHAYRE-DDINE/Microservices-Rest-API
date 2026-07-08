package sys.paymentgatewayservice.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import sys.paymentgatewayservice.model.Payment;

import java.util.List;
import java.util.Optional;

@Repository
public interface PaymentRepository extends JpaRepository<Payment, Long> {
    Optional<Payment> findByIdempotencyKey(String idempotencyKey);
    List<Payment> findByAffiliateId(Long affiliateId);
    Optional<Payment> findByGatewayReference(String gatewayReference);
    List<Payment> findByStatusAndConversionIdIsNullAndProductIdIsNotNull(Payment.PaymentStatus status);
}
