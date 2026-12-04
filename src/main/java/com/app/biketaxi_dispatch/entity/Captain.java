package com.app.biketaxi_dispatch.entity;

import com.app.biketaxi_dispatch.enums.CaptainStatus;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "captains")
@Getter
@Setter
@NoArgsConstructor
public class Captain extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "full_name", nullable = false, length = 120)
    private String fullName;

    @Column(nullable = false, unique = true, length = 150)
    private String email;

    @Column(name = "phone_number", length = 30)
    private String phoneNumber;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Column(name = "license_number", nullable = false, length = 60)
    private String licenseNumber;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private CaptainStatus status = CaptainStatus.PENDING_APPROVAL;

    @Column(nullable = false)
    private boolean online = false;

    public Captain(String fullName, String email, String phoneNumber, String passwordHash, String licenseNumber) {
        this.fullName = fullName;
        this.email = email;
        this.phoneNumber = phoneNumber;
        this.passwordHash = passwordHash;
        this.licenseNumber = licenseNumber;
        this.status = CaptainStatus.PENDING_APPROVAL;
        this.online = false;
    }
}
