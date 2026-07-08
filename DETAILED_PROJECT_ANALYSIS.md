# Analyse Technique Approfondie & Guide de la Plateforme d'Affiliation

Ce document présente une analyse technique détaillée de la **Plateforme d'Affiliation**, un système distribué de niveau entreprise conçu pour gérer le cycle de vie complet du marketing d'affiliation. Il détaille l'architecture des microservices, les modèles de données, les relations inter-services, les workflows opérationnels et l'interface utilisateur.

---

## 1. Vue d'Ensemble & Architecture Globale

La plateforme est construite selon une architecture de **microservices** où chaque service est autonome, possède sa propre base de données logique et communique de manière synchrone via **REST** ou en temps réel via **WebSockets (STOMP)**.

### Schéma de l'Architecture Technique
```mermaid
flowchart TB
    PayPal["PayPal Sandbox"] -->|Webhook POST /api/payments/webhook| Payment

    subgraph Docker["Réseau Docker: affiliate-net"]
        Frontend["Next.js Frontend<br/>Port 3000"]

        Affiliate["Affiliate Service<br/>Port 8081<br/>Base: affiliate_db"]
        Campaign["Campaign Service<br/>Port 8082<br/>Base: campaign_db"]
        Product["Product Service<br/>Port 8085<br/>Base: product_db"]
        Conversion["Conversion Service<br/>Port 8083<br/>Base: conversion_db"]
        Payment["Payment Gateway Service<br/>Port 8084<br/>Base: payment_db"]

        MySQL[("MySQL 8 Container<br/>Bases isolées")]
        LiveFeed["Flux en direct (WebSockets)"]

        Frontend -->|REST Proxy| Affiliate
        Frontend -->|REST Proxy| Campaign
        Frontend -->|REST Proxy| Product
        Frontend -->|REST Proxy| Conversion
        Frontend -->|REST Proxy| Payment

        Product -->|Validation REST| Affiliate
        Product -->|Validation REST| Campaign

        Conversion -->|Validation REST| Affiliate
        Conversion -->|Validation REST| Campaign
        Conversion -->|Validation REST| Product

        Payment -->|Validation REST| Affiliate
        Payment -->|Validation REST| Campaign

        Affiliate --> MySQL
        Campaign --> MySQL
        Product --> MySQL
        Conversion --> MySQL
        Payment --> MySQL

        Payment -->|WebSocket STOMP /topic/payments| LiveFeed
    end
```

### Stack Technique de Référence
*   **Backend :** Spring Boot 3.4.2, Java 17, Spring Data JPA, Hibernate, Lombok, Spring Message (STOMP/WebSockets).
*   **Frontend :** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Lucide Icons.
*   **Base de Données :** MySQL 8.0 (1 instance avec 5 bases de données logiques distinctes).
*   **DevOps & Tunneling :** Docker, Docker Compose, Nginx/Next.js Proxy, Ngrok (pour les webhooks entrants de PayPal).

---

## 2. Conception de la Base de Données & Relations Multi-Bases

Pour garantir un couplage lâche, la plateforme applique le modèle **Database-per-Service**. Les services ne partagent aucun schéma de base de données et ne peuvent pas faire de jointures SQL directes. Les relations entre les entités sont gérées de manière applicative à l'aide d'**identifiants partagés (Shared Identity)**.

### Schéma de Classe Logique et Relations Inter-Services
```mermaid
classDiagram
    direction LR

    class Affiliate {
        -long id
        -String name
        -String email
        -boolean active
        -String phone
        -String website
    }

    class Campaign {
        -Long id
        -Long affiliateId
        -String name
        -String description
        -BigDecimal commissionRate
        -LocalDate startDate
        -LocalDate endDate
        -Boolean active
    }

    class Product {
        -Long id
        -String name
        -String description
        -BigDecimal price
        -BigDecimal commissionPercentage
        -String sku
        -String category
        -Long affiliateId
        -Long campaignId
        -Boolean active
    }

    class Conversion {
        -Long id
        -Long affiliateId
        -Long campaignId
        -BigDecimal saleAmount
        -BigDecimal commission
        -ConversionStatus status
    }

    class Payment {
        -Long id
        -String idempotencyKey
        -Long affiliateId
        -Long campaignId
        -Long conversionId
        -BigDecimal amount
        -BigDecimal commission
        -String currency
        -PaymentStatus status
        -String paymentMethod
        -String gatewayReference
    }

    class PaypalSettings {
        -String provider
        -String clientId
        -String environment
        -String secretKey
        -String webhookId
    }

    %% Relations logiques matérialisées par des IDs
    Affiliate "1" .. "0..*" Campaign : Lié par affiliateId
    Affiliate "1" .. "0..*" Product : Propriétaire (affiliateId)
    Campaign "1" .. "0..*" Product : Associé à (campaignId)
    Affiliate "1" .. "0..*" Conversion : Générée par (affiliateId)
    Campaign "1" .. "0..*" Conversion : Rattachée à (campaignId)
    Product "1" .. "0..*" Conversion : Achat de (productId)
    Conversion "0..1" .. "0..1" Payment : Réglée par (conversionId)
    Affiliate "1" .. "0..*" Payment : Rémunéré (affiliateId)
```

### Stratégies d'Intégrité et d'Optimisation des Données
1.  **Utilisation de BigDecimal :** Toutes les valeurs financières (prix des produits, montant des ventes, commissions calculées) utilisent le type `BigDecimal` avec une précision de `10` et une échelle de `2` au niveau JPA et MySQL. Cela élimine les erreurs d'arrondi à virgule flottante inhérentes aux types `float` ou `double`.
2.  **Indexation Stratégique :** Les requêtes fréquentes de recherche et de validation sont accélérées par des index JPA :
    *   `campaigns` : Index sur `active` et index composite sur `(start_date, end_date)`.
    *   `conversions` : Index sur `affiliate_id`, `campaign_id` et `status`.
    *   `products` : Index sur `sku` (unique), `affiliate_id`, `campaign_id` et `active`.
3.  **Idempotence des Paiements :** La table `payments` dispose d'une contrainte unique sur `idempotencyKey`. Si un processus tente d'enregistrer deux fois le même paiement (par exemple, à cause d'un double clic ou d'une retransmission réseau), la base de données rejette l'écriture, empêchant la double facturation.

---

## 3. Analyse Détaillée des Microservices Backend

Chaque microservice Spring Boot est architecturé selon le modèle de conception en couches (N-Tier Pattern) :
*   **Controller Layer :** Reçoit les requêtes HTTP, valide les entrées avec `jakarta.validation` et renvoie des DTO.
*   **Service Layer :** Orchestre les transactions, applique les règles métier et effectue les appels REST inter-services.
*   **Repository Layer :** Fournit l'abstraction de données via Spring Data JPA.
*   **DTO Layer :** Isole les entités JPA internes des flux API externes.
*   **GlobalExceptionHandler :** Capture les exceptions de validation et métier pour renvoyer des réponses standardisées (`ApiError`).

### 🟢 1. Affiliate Service (Port 8081)
*   **Rôle :** Gère les comptes et le statut des affiliés.
*   **Base de données :** `affiliate_db`
*   **Entité Clé :** [Affiliate](file:///c:/Users/Khayreddine/IdeaProjects/affiliate-platform/backend/affiliate-service/src/main/java/sys/affiliateservice/model/Affiliate.java)
*   **Points d'Intérêt :**
    *   Il expose des API CRUD standard pour gérer le nom, l'email (format validé), le téléphone, le site web et l'indicateur d'activité (`active`).
    *   Ce service sert de point d'ancrage pour tous les autres services. Si un affilié est désactivé (`active = false`), les autres microservices bloquent immédiatement ses opérations.

### 🟡 2. Campaign Service (Port 8082)
*   **Rôle :** Gère les contrats de commissions et les dates d'offres promotionnelles.
*   **Base de données :** `campaign_db`
*   **Entité Clé :** [Campaign](file:///c:/Users/Khayreddine/IdeaProjects/affiliate-platform/backend/campaign-service/src/main/java/sys/campaignservice/model/Campaign.java)
*   **Points d'Intérêt :**
    *   Il définit le taux de commission (`commissionRate`), exprimé en pourcentage (ex. : `15.00` pour 15%).
    *   Il conserve les dates de début et de fin de validité de la campagne.

### 🔵 3. Product Service (Port 8085)
*   **Rôle :** Catalogue des articles en promotion.
*   **Base de données :** `product_db`
*   **Entité Clé :** [Product](file:///c:/Users/Khayreddine/IdeaProjects/affiliate-platform/backend/product-service/src/main/java/sys/productservice/model/Product.java)
*   **Points d'Intérêt :**
    *   Chaque produit est lié à un `affiliateId` (créateur) et éventuellement à un `campaignId` (offre associée).
    *   **Résolution Métier Cross-Service :** Pour enrichir la réponse DTO, le service utilise `RestClient` de manière asynchrone/parallèle pour récupérer le nom de l'affilié et le nom de la campagne depuis leurs services respectifs ([ProductService.java:L41-L84](file:///c:/Users/Khayreddine/IdeaProjects/affiliate-platform/backend/product-service/src/main/java/sys/productservice/service/ProductService.java#L41-L84)). Il utilise des ensembles (`Set`) d'identifiants uniques pour minimiser le nombre d'appels réseau (Single Call Optimization).

### 🔴 4. Conversion Service (Port 8083)
*   **Rôle :** Enregistre et valide les ventes générées par les affiliés.
*   **Base de données :** `conversion_db`
*   **Entité Clé :** [Conversion](file:///c:/Users/Khayreddine/IdeaProjects/affiliate-platform/backend/conversion-service/src/main/java/sys/conversionservice/model/Conversion.java)
*   **Mécanisme de Triple Validation :**
    Lorsqu'une conversion est soumise via POST `/api/conversions`, le service effectue trois appels REST synchrones pour s'assurer que la vente est légitime ([ConversionService.java:L47-L84](file:///c:/Users/Khayreddine/IdeaProjects/affiliate-platform/backend/conversion-service/src/main/java/sys/conversionservice/service/ConversionService.java#L47-L84)) :
    1.  **Validation Affilié :** Interroge `affiliate-service`. L'affilié doit exister et avoir le statut `active = true`.
    2.  **Validation Campagne :** Interroge `campaign-service`. La campagne doit exister et être active.
    3.  **Validation Produit :** Interroge `product-service`. Le produit doit être référencé et actif.
    
    Une fois ces validations passées, le taux de commission de la campagne est appliqué au montant de la vente (`saleAmount * rate / 100`) et stocké avec le statut `COMPLETED`.

### 💳 5. Payment Gateway Service (Port 8084)
*   **Rôle :** Traite les règlements financiers, communique avec les API sandbox de PayPal et diffuse les événements en temps réel via WebSockets.
*   **Base de données :** `payment_db`
*   **Entité Clé :** [Payment](file:///c:/Users/Khayreddine/IdeaProjects/affiliate-platform/backend/payment-gateway-service/src/main/java/sys/paymentgatewayservice/model/Payment.java)
*   **Double Flux de Traitement (PayPal vs. Credit Card) :**
    *   **Paiement par Carte Bancaire (Credit Card) :** Traité de manière simulée localement pour les tests rapides. Les coordonnées de carte saisies sur le frontend sont envoyées directement au service qui bypass l'intégration réelle si la méthode contient `CREDIT_CARD`.
    *   **Paiement PayPal Sandbox (Réel) :** Utilise les scripts officiels de PayPal côté frontend pour capturer les fonds. Une fois les fonds capturés sur les serveurs de PayPal, l'identifiant de capture (`capture.id`) est envoyé au backend comme référence de passerelle.
*   **Gestion des échecs et Webhooks :**
    Le service écoute les webhooks PayPal (POST `/api/payments/webhook`). Si un événement `PAYMENT.CAPTURE.COMPLETED` arrive, le paiement passe au statut `COMPLETED`. S'il s'agit d'un événement de refus (`PAYMENT.CAPTURE.DECLINED`), le statut est mis à jour en `FAILED`.
*   **WebSocket Notification Center :**
    Dès qu'un paiement change de statut (réussite ou échec), le [WebSocketNotificationService](file:///c:/Users/Khayreddine/IdeaProjects/affiliate-platform/backend/payment-gateway-service/src/main/java/sys/paymentgatewayservice/service/WebSocketNotificationService.java) enregistre une alerte en base de données et publie un message sur le canal STOMP `/topic/payments`.

---

## 4. Architecture Frontend & Communication Temps Réel

Le frontend Next.js 16 est conçu pour offrir une console d'administration réactive et un système de checkout fluide.

### Reverse-Proxy Next.js
Pour contourner les problèmes de CORS (Cross-Origin Resource Sharing) en développement local et simplifier le routage réseau dans Docker, le frontend utilise une route dynamique générique ([backend.ts](file:///c:/Users/Khayreddine/IdeaProjects/affiliate-platform/frontend/lib/backend.ts)).
Toutes les requêtes vers `/api/backend/{service}/{path}` sont interceptées par le serveur Next.js et redirigées vers l'adresse Docker appropriée (ex : `http://campaign-service:8082`). Ce proxy gère également les en-têtes réseau et impose un timeout de `30s` pour les mutations d'écriture et `5s` pour les lectures.

### Le Client WebSockets STOMP Natif
L'un des aspects les plus robustes de l'interface réside dans le composant [NotificationBell.tsx](file:///c:/Users/Khayreddine/IdeaProjects/affiliate-platform/frontend/components/notification-bell.tsx). Au lieu d'intégrer une lourde bibliothèque externe, le composant implémente un client **STOMP sur WebSocket natif** :
1.  Il ouvre une instance `WebSocket` sur `ws://[host]:8084/ws/notifications-native`.
2.  Il envoie et décode les trames STOMP manuellement en analysant les sauts de ligne (`\n`) et le caractère nul (`\0`) de fin de trame.
3.  Il souscrit aux canaux `/topic/payments` et `/topic/admin/alerts`.
4.  À la réception d'un événement, il met à jour la liste des alertes et déclenche une notification visuelle réactive (toast avec Sonner).

---

## 5. Analyse Détaillée des Processus Métier (Workflows)

### 📈 Processus 1 : Création d'une Campagne et d'un Produit
```mermaid
sequenceDiagram
    actor Admin as Administrateur
    participant FE as Frontend Dashboard
    participant AFF as Affiliate Service
    participant CMP as Campaign Service
    participant PROD as Product Service

    Admin->>FE: Crée un nouvel affilié (ex: ID 5)
    FE->>AFF: POST /api/affiliate
    AFF-->>FE: Affilié créé (Statut Actif)

    Admin->>FE: Crée une campagne pour cet affilié
    FE->>CMP: POST /api/campaigns (affiliateId: 5, commissionRate: 10.0)
    CMP-->>FE: Campagne créée et activée

    Admin->>FE: Crée un produit à promouvoir
    FE->>PROD: POST /api/products (affiliateId: 5, campaignId: X, price: 100.0)
    PROD->>AFF: GET /api/affiliate/5 (Validation)
    AFF-->>PROD: Ok (Actif)
    PROD->>CMP: GET /api/campaigns/X (Validation)
    CMP-->>PROD: Ok (Actif)
    PROD-->>FE: Produit enregistré avec SKU unique
```

### 🛒 Processus 2 : Achat Client (Checkout) et Enregistrement des Commissions
Ce workflow illustre le parcours de l'acheteur lorsqu'il clique sur le lien d'affiliation généré :
```mermaid
sequenceDiagram
    actor Client as Acheteur / Visiteur
    participant Checkout as Page de Checkout Frontend
    participant PP as Script PayPal SDK
    participant CONV as Conversion Service
    participant PAY as Payment Service
    participant WS as WebSocket Live Feed

    Client->>Checkout: Ouvre le lien d'affiliation (?aff=5&camp=2&prod=9)
    Checkout->>PP: Charge les boutons sécurisés PayPal (Client ID)
    Client->>PP: Valide le paiement (Formulaire Carte ou PayPal Login)
    PP->>PP: Capture les fonds côté serveurs PayPal
    PP-->>Checkout: Retourne l'ID de capture PayPal (ex: CAP-9988)

    rect rgb(240, 248, 255)
        Note over Checkout, CONV: Phase d'enregistrement de la commission
        Checkout->>CONV: POST /api/conversions (affiliateId: 5, campaignId: 2, saleAmount: 100.0)
        CONV->>CONV: Valide l'affilié, la campagne et le produit
        CONV->>CONV: Calcule la commission (ex: 10% de 100.0 = 10.0)
        CONV-->>Checkout: Renvoie l'ID de conversion enregistré
    end

    rect rgb(245, 245, 245)
        Note over Checkout, WS: Phase d'enregistrement du paiement
        Checkout->>PAY: POST /api/payments (gatewayReference: CAP-9988, conversionId: Y, method: PAYPAL)
        PAY->>PAY: Vérifie la clé d'idempotence (pay-CAP-9988)
        PAY->>PAY: Enregistre le paiement au statut COMPLETED
        PAY->>WS: Diffuse l'événement de réussite sur /topic/payments
        WS-->>Checkout: Affiche l'écran de succès au client
    end
```

---

## 6. Simulation des Échecs et Tests Négatifs (Negative Testing)

Dans un système financier, la gestion des erreurs de paiement (fonds insuffisants, cartes expirées, échecs de sécurité 3D Secure) est aussi cruciale que la réussite des transactions.

### Flux de Traitement des Échecs de Paiement
```mermaid
sequenceDiagram
    actor Client as Acheteur / Visiteur
    participant Checkout as Page de Checkout Frontend
    participant PP as Script PayPal SDK
    participant PAY as Payment Service
    participant WS as WebSocket Live Feed

    Client->>Checkout: Tente de payer avec une carte déclinée
    Checkout->>PP: Exécute la transaction
    PP-->>Checkout: Échec du paiement (ex: INSTRUMENT_DECLINED)
    
    Checkout->>PAY: POST /api/payments (status: FAILED, method: CREDIT_CARD_DECLINED)
    PAY->>PAY: Enregistre l'échec de la transaction avec le motif (failureReason)
    PAY->>WS: Alerte admin sur /topic/admin/alerts & /topic/payments
    WS-->>Checkout: Affiche un toast d'avertissement et réinitialise le formulaire
```

### Comment Activer et Tester les Refus Réels dans la Sandbox PayPal
Pour tester les scénarios de rejet réels de la passerelle de paiement dans l'environnement Sandbox :
1.  **Activer les tests négatifs (Negative Testing) :**
    *   Connectez-vous au portail **PayPal Developer**.
    *   Allez dans **Sandbox Accounts** et éditez le compte Marchand (Business) associé à votre clé client (`clientId`).
    *   Dans l'onglet **Settings**, passez **Negative Testing** à **On**.
2.  **Déclencher un rejet de carte (ex. : `INSTRUMENT_DECLINED`) :**
    *   Sur la page de checkout de la plateforme, sélectionnez le mode de paiement **Carte**.
    *   Saisissez le numéro de carte de test standard : `4111 1111 1111 1111`.
    *   Dans le champ du nom du titulaire de la carte, saisissez précisément **`INSTRUMENT_DECLINED`**.
    *   Cliquez sur Payer.
3.  **Comportement Attendue :**
    *   Le SDK PayPal intercepte la valeur et simule un rejet bancaire.
    *   Le callback `onError` du frontend Next.js est déclenché.
    *   Une requête POST est envoyée au backend pour loguer l'échec.
    *   Une notification s'affiche sur le tableau de bord de l'administrateur, indiquant un échec de paiement en temps réel.

---

## 7. Structure de Déploiement et d'Orchestration Docker

La plateforme utilise Docker Compose pour garantir la portabilité totale de l'environnement de développement.

### Fichier Docker Compose (`docker-compose.yml`)
Le fichier configure les dépendances réseau et de démarrage de l'infrastructure :
*   **Base de données MySQL unique :** Expose le port `3306` et crée automatiquement les 5 bases logiques.
*   **Mécanisme de Healthcheck :** Les microservices Java ont une dépendance stricte sur la base de données. L'attribut `depends_on` avec la condition `service_healthy` garantit qu'aucun service Java ne démarre avant que le serveur MySQL ne réponde positivement à la commande `mysqladmin ping` ([docker-compose.yml:L15-L21](file:///c:/Users/Khayreddine/IdeaProjects/affiliate-platform/backend/docker-compose.yml#L15-L21)).
*   **Tunneling Ngrok intégré :** Permet d'exposer localement le service de paiement (`payment-gateway-service:8084`) sur internet. C'est indispensable pour que les serveurs sandbox de PayPal puissent envoyer des notifications webhook de manière asynchrone à votre machine locale.

### Suite de Validation Automatisée (`test-all.ps1`)
Pour valider l'intégrité du système après un déploiement ou une modification de code, la plateforme intègre un script PowerShell complet ([test-all.ps1](file:///c:/Users/Khayreddine/IdeaProjects/affiliate-platform/backend/test-all.ps1)). Ce script simule des requêtes API directes et valide l'ensemble du cycle de vie :
1.  **Affiliés :** Crée un affilié avec des valeurs aléatoires, liste les affiliés existants et récupère l'affilié créé par son ID.
2.  **Campagnes :** Enregistre une offre de commission active liée à l'affilié.
3.  **Produits :** Ajoute un produit en validant la récupération automatique des noms d'affilié et de campagne associés.
4.  **Conversions :** Enregistre une conversion et vérifie que la commission est calculée correctement.
5.  **Paiements :** Crée un paiement avec clé d'idempotence, effectue un remboursement partiel et vérifie la mise à jour des statuts.

---

## 8. Captures d'Écran et Interfaces Clés

Les interfaces de la plateforme sont conçues pour être esthétiques, dynamiques et riches en micro-animations. Voici les visuels correspondant aux différentes étapes opérationnelles :

### Page d'Accueil & Vue Opérationnelle Générale
![Page de bienvenue de la console d'affiliation](images/dashboard-welcome-page.png)

### Vue d'Ensemble du Tableau de Bord Principal
![Vue d'ensemble avec statistiques globales et flux en direct](images/dashboard-main-overview.png)

### Liste des Affiliés Partenaires
![Interface de gestion des affiliés](images/dashboard-affiliates-list.png)

### Liste des Campagnes Actives
![Interface de configuration des campagnes](images/dashboard-campaigns-list.png)

### Catalogue des Produits et Liens Checkout
![Catalogue des produits avec détails enrichis](images/dashboard-products-list.png)

### Suivi en Temps Réel du Flux des Paiements (Live Feed)
![Alerte de paiement en direct dans le panneau des notifications](images/dashboard-live-feed.png)

### Paramétrage de la Passerelle PayPal
![Configuration des informations d'identification PayPal](images/dashboard-settings-paypal.png)

### Écran de Checkout Client (Intégration PayPal)
![Interface de checkout sécurisée](images/Consultation%20du%20produit%20et%20capture%20du%20paiement%20PayPal.PNG)
