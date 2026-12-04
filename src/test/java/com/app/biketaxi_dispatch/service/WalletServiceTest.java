package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.repository.LedgerEntryRepository;
import com.app.biketaxi_dispatch.repository.RiderRepository;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class WalletServiceTest {
    @Test void returnsLedgerDerivedRiderBalance() {
        RiderRepository riders = mock(RiderRepository.class);
        LedgerEntryRepository ledger = mock(LedgerEntryRepository.class);
        when(riders.existsById(4L)).thenReturn(true);
        when(ledger.sumRiderBalance(4L)).thenReturn(new BigDecimal("75.50"));
        assertEquals(new BigDecimal("75.50"), new WalletService(riders, ledger).riderBalance(4L).balance());
    }
}
