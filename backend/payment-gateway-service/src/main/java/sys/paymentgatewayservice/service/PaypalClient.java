package sys.paymentgatewayservice.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

import sys.paymentgatewayservice.model.PaypalSettings;
import sys.paymentgatewayservice.repository.PaypalSettingsRepository;

import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@Slf4j
public class PaypalClient {

    private final PaypalSettingsRepository settingsRepository;
    private final RestClient restClient;

    public PaypalClient(PaypalSettingsRepository settingsRepository) {
        this.settingsRepository = settingsRepository;
        this.restClient = RestClient.builder().build();
    }

    private PaypalSettings getSettings() {
        return settingsRepository.findById("PAYPAL")
                .orElseThrow(() -> new RuntimeException("PayPal is not configured"));
    }

    private String getBaseUrl() {
        return "sandbox".equalsIgnoreCase(getSettings().getEnvironment()) ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com";
    }

    private String getAccessToken() {
        PaypalSettings settings = getSettings();
        String auth = settings.getClientId() + ":" + settings.getSecretKey();
        String encodedAuth = Base64.getEncoder().encodeToString(auth.getBytes());

        MultiValueMap<String, String> body = new LinkedMultiValueMap<>();
        body.add("grant_type", "client_credentials");

        Map<String, Object> response = restClient.post()
                .uri(getBaseUrl() + "/v1/oauth2/token")
                .header(HttpHeaders.AUTHORIZATION, "Basic " + encodedAuth)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(body)
                .retrieve()
                .body(Map.class);

        return (String) response.get("access_token");
    }

    public Map<String, Object> createOrder(Double amount, String currency, String referenceId) {
        String accessToken = getAccessToken();

        Map<String, Object> amountMap = new HashMap<>();
        amountMap.put("currency_code", currency);
        amountMap.put("value", String.format("%.2f", amount).replace(",", "."));

        Map<String, Object> purchaseUnit = new HashMap<>();
        purchaseUnit.put("reference_id", referenceId);
        purchaseUnit.put("amount", amountMap);

        Map<String, Object> orderRequest = new HashMap<>();
        orderRequest.put("intent", "CAPTURE");
        orderRequest.put("purchase_units", List.of(purchaseUnit));

        // Suppress shipping address collection — digital/affiliate product
        Map<String, Object> applicationContext = new HashMap<>();
        applicationContext.put("shipping_preference", "NO_SHIPPING");
        orderRequest.put("application_context", applicationContext);

        return restClient.post()
                .uri(getBaseUrl() + "/v2/checkout/orders")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                .contentType(MediaType.APPLICATION_JSON)
                .body(orderRequest)
                .retrieve()
                .body(Map.class);
    }
}
