package sys.paymentgatewayservice.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import sys.paymentgatewayservice.model.Notification;
import sys.paymentgatewayservice.repository.NotificationRepository;

import java.util.Comparator;
import java.util.List;

@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationRepository notificationRepository;

    @GetMapping("/admin")
    public ResponseEntity<List<Notification>> getAdminNotifications() {
        List<Notification> notifications = notificationRepository.findAll().stream()
                .sorted(Comparator.comparing(Notification::getCreatedAt, Comparator.nullsLast(Comparator.naturalOrder())).reversed())
                .limit(50)
                .toList();
        return ResponseEntity.ok(notifications);
    }

    @GetMapping("/affiliate/{affiliateId}")
    public ResponseEntity<List<Notification>> getAffiliateNotifications(@PathVariable Long affiliateId) {
        return ResponseEntity.ok(notificationRepository.findByAffiliateIdOrderByCreatedAtDesc(affiliateId));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteNotification(@PathVariable Long id) {
        if (!notificationRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        notificationRepository.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}
