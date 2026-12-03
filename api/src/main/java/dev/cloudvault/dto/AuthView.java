package dev.cloudvault.dto;

public record AuthView(String accessToken, int expiresIn, UserView user) {}
