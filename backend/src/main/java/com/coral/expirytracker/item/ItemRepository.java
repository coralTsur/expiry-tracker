package com.coral.expirytracker.item;

import java.time.LocalDate;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface ItemRepository extends JpaRepository<Item, Long>, JpaSpecificationExecutor<Item> {

	List<Item> findByRedeemedFalseAndExpirationDateBetweenOrderByExpirationDateAsc(LocalDate from, LocalDate to);

}
