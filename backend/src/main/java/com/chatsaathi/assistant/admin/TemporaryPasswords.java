package com.chatsaathi.assistant.admin;

import java.security.SecureRandom;

/** Readable one-time passwords for admin resets: no look-alike characters (0/O, 1/l/I). */
final class TemporaryPasswords {
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private TemporaryPasswords() {}

    /** 12 characters in groups of four, e.g. "Kp7x-Qm3R-tW9a"; always contains a digit. */
    static String generate() {
        while (true) {
            StringBuilder sb = new StringBuilder(14);
            for (int i = 0; i < 12; i++) {
                if (i > 0 && i % 4 == 0) sb.append('-');
                sb.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
            }
            String s = sb.toString();
            if (s.chars().anyMatch(Character::isDigit)) return s;
        }
    }
}
