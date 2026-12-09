package com.chatsaathi.assistant.referral;

import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class ReferralServiceTest {
    @Test
    void codesAreEightUnambiguousCharacters() {
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < 1000; i++) {
            String code = ReferralService.generateCode();
            assertThat(code).matches("[A-HJ-NP-Z2-9]{8}");
            seen.add(code);
        }
        assertThat(seen).hasSizeGreaterThan(995);
    }

    @Test
    void normalizesWhatPeopleType() {
        assertThat(ReferralService.normalize("  ab7k9qxz ")).isEqualTo("AB7K9QXZ");
        assertThat(ReferralService.normalize(null)).isEmpty();
    }
}
