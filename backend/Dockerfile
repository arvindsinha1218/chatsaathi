# ---- build ----
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /src
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src ./src
RUN mvn -B -q package -DskipTests

# ---- run ----
FROM eclipse-temurin:17-jre
RUN useradd --system --uid 10001 app && mkdir -p /data/uploads && chown -R app /data
WORKDIR /app
COPY --from=build /src/target/assistant-*.jar app.jar
USER app
ENV STORAGE_DIR=/data/uploads \
    JAVA_OPTS="-XX:MaxRAMPercentage=70"
EXPOSE 8080
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
