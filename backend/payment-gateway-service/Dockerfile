# ==========================
# BUILD STAGE
# ==========================
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app

# Cache dependencies
COPY pom.xml .
RUN mvn dependency:go-offline -B

# Copy source & build
COPY src ./src
RUN mvn clean package -DskipTests

# ==========================
# RUN STAGE
# ==========================
FROM eclipse-temurin:17-jre-jammy
WORKDIR /app

# Copy built JAR
COPY --from=build /app/target/*.jar app.jar

EXPOSE 8084

ENTRYPOINT ["java", "-jar", "app.jar"]

