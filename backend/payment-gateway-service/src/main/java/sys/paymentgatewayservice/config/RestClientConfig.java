package sys.paymentgatewayservice.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

@Configuration
public class RestClientConfig {

    @Value("${service.affiliate.url}")
    private String affiliateServiceUrl;

    @Value("${service.campaign.url}")
    private String campaignServiceUrl;

    @Value("${service.conversion.url}")
    private String conversionServiceUrl;

    @Bean
    public RestClient affiliateRestClient() {
        return RestClient.builder()
                .baseUrl(affiliateServiceUrl)
                .build();
    }

    @Bean
    public RestClient campaignRestClient() {
        return RestClient.builder()
                .baseUrl(campaignServiceUrl)
                .build();
    }

    @Bean
    public RestClient conversionRestClient() {
        return RestClient.builder()
                .baseUrl(conversionServiceUrl)
                .build();
    }
}
