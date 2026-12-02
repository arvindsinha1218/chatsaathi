package com.chatsaathi.assistant.common;

import com.zaxxer.hikari.HikariDataSource;
import org.springframework.boot.autoconfigure.jdbc.DataSourceProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;

import javax.sql.DataSource;

@Configuration
public class DataSourceConfig {

    @Bean
    @Primary
    public DataSource dataSource(DataSourceProperties properties) {
        HikariDataSource hikari = properties.initializeDataSourceBuilder().type(HikariDataSource.class).build();
        hikari.setMaximumPoolSize(10);
        hikari.setPoolName("chatsaathi");
        return new TenantAwareDataSource(hikari);
    }
}
