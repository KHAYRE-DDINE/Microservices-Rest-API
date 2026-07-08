package sys.paymentgatewayservice.controller;

import org.springframework.web.bind.annotation.*;
import sys.paymentgatewayservice.model.PaypalSettings;
import sys.paymentgatewayservice.repository.PaypalSettingsRepository;

import java.time.LocalDateTime;
import java.util.Map;

@RestController
@RequestMapping("/api/settings")
public class SettingsController {

    private final PaypalSettingsRepository repository;

    public SettingsController(PaypalSettingsRepository repository) {
        this.repository = repository;
    }

    @GetMapping("/paypal")
    public PaypalSettings getPaypalSettings() {
        return repository.findById("PAYPAL").orElse(new PaypalSettings());
    }

    @GetMapping("/paypal/public")
    public Map<String, String> getPublicPaypalSettings() {
        PaypalSettings settings = repository.findById("PAYPAL").orElse(new PaypalSettings());
        return Map.of(
            "clientId", settings.getClientId() != null ? settings.getClientId() : "",
            "environment", settings.getEnvironment() != null ? settings.getEnvironment() : "sandbox"
        );
    }

    @PutMapping("/paypal")
    public PaypalSettings updatePaypalSettings(@RequestBody PaypalSettings settings) {
        settings.setProvider("PAYPAL");
        settings.setUpdatedAt(LocalDateTime.now());
        return repository.save(settings);
    }
}
