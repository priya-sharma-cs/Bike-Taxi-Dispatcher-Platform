package com.app.biketaxi_dispatch.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

@Service
public class RideOtpService {
    private static final int NONCE_LENGTH = 12;
    private final SecureRandom random = new SecureRandom();
    private final SecretKeySpec encryptionKey;

    public RideOtpService(@Value("${ride.otp.encryption-key:}") String configuredKey) {
        byte[] keyBytes;
        if (configuredKey == null || configuredKey.isBlank()) {
            keyBytes = new byte[32];
            random.nextBytes(keyBytes);
        } else {
            try {
                keyBytes = MessageDigest.getInstance("SHA-256")
                        .digest(configuredKey.getBytes(StandardCharsets.UTF_8));
            } catch (GeneralSecurityException exception) {
                throw new IllegalStateException("SHA-256 is required for ride OTP encryption", exception);
            }
        }
        encryptionKey = new SecretKeySpec(keyBytes, "AES");
    }

    public String generate() {
        return String.format("%08d", random.nextInt(100_000_000));
    }

    public String encrypt(String otp) {
        byte[] nonce = new byte[NONCE_LENGTH];
        random.nextBytes(nonce);
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, encryptionKey, new GCMParameterSpec(128, nonce));
            byte[] encrypted = cipher.doFinal(otp.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(
                    ByteBuffer.allocate(nonce.length + encrypted.length).put(nonce).put(encrypted).array());
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("Unable to protect ride start code", exception);
        }
    }

    public String decrypt(String encryptedOtp) throws GeneralSecurityException {
        byte[] payload = Base64.getUrlDecoder().decode(encryptedOtp);
        if (payload.length <= NONCE_LENGTH) throw new GeneralSecurityException("Invalid encrypted ride start code");
        ByteBuffer buffer = ByteBuffer.wrap(payload);
        byte[] nonce = new byte[NONCE_LENGTH];
        buffer.get(nonce);
        byte[] encrypted = new byte[buffer.remaining()];
        buffer.get(encrypted);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, encryptionKey, new GCMParameterSpec(128, nonce));
        return new String(cipher.doFinal(encrypted), StandardCharsets.UTF_8);
    }
}
