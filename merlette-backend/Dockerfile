# Stage 1: Build Spring Boot fat JAR with the project's Maven Wrapper
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /app

COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN chmod +x mvnw && ./mvnw dependency:go-offline -B

COPY src src
RUN ./mvnw package -DskipTests -B

# Stage 2: Minimal JRE runtime
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN addgroup -S merlette && adduser -S merlette -G merlette \
    && mkdir -p /app/uploads \
    && chown -R merlette:merlette /app

COPY --from=build --chown=merlette:merlette /app/target/*.jar /app/app.jar

USER merlette
EXPOSE 8080

ENTRYPOINT ["sh", "-c", "exec java ${JAVA_OPTS:-} -jar /app/app.jar"]
