package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.WalletResponse;
import com.app.biketaxi_dispatch.repository.LedgerEntryRepository;
import com.app.biketaxi_dispatch.repository.RiderRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WalletService {
    private final RiderRepository riders;
    private final LedgerEntryRepository ledger;
    public WalletService(RiderRepository riders, LedgerEntryRepository ledger) {
        this.riders = riders;
        this.ledger = ledger;
    }
    @Transactional(readOnly = true)
    public WalletResponse riderBalance(Long riderId) {
        if (!riders.existsById(riderId)) throw ApiException.notFound("Rider not found");
        return new WalletResponse(riderId, ledger.sumRiderBalance(riderId));
    }
}
