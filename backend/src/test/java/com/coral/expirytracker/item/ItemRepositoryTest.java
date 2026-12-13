package com.coral.expirytracker.item;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.data.domain.Sort;

@DataJpaTest
class ItemRepositoryTest {

	private static final LocalDate TODAY = LocalDate.of(2030, 1, 15);

	@Autowired
	private ItemRepository repository;

	@BeforeEach
	void removeSampleData() {
		repository.deleteAll();
	}

	@Test
	void returnsItemsSortedByExpirationDate() {
		repository.save(item("In 20 days", TODAY.plusDays(20)));
		repository.save(item("In 5 days", TODAY.plusDays(5)));
		repository.save(item("In 10 days", TODAY.plusDays(10)));

		assertThat(findExpiringWithin30Days())
				.extracting(Item::getName)
				.containsExactly("In 5 days", "In 10 days", "In 20 days");
	}

	@Test
	void includesBothBoundaries() {
		repository.save(item("Today", TODAY));
		repository.save(item("In 30 days", TODAY.plusDays(30)));

		assertThat(findExpiringWithin30Days())
				.extracting(Item::getName)
				.containsExactly("Today", "In 30 days");
	}

	@Test
	void excludesItemsOutsideTheWindow() {
		repository.save(item("Yesterday", TODAY.minusDays(1)));
		repository.save(item("In 31 days", TODAY.plusDays(31)));

		assertThat(findExpiringWithin30Days()).isEmpty();
	}

	@Test
	void excludesRedeemedItems() {
		Item redeemedItem = item("Redeemed", TODAY.plusDays(5));
		redeemedItem.setRedeemed(true);
		repository.save(redeemedItem);

		assertThat(findExpiringWithin30Days()).isEmpty();
	}

	private List<Item> findExpiringWithin30Days() {
		return repository.findByRedeemedFalseAndExpirationDateBetweenOrderByExpirationDateAsc(TODAY, TODAY.plusDays(30));
	}

	@Test
	void noFilter_returnsEveryRowIncludingRedeemedAndExpired_sortedByDate() {
		repository.save(item("Future", TODAY.plusDays(40)));
		repository.save(item("Expired", TODAY.minusDays(10)));
		repository.save(redeemedItem("Redeemed", Category.GIFT_CARD, TODAY.plusDays(5)));

		assertThat(find(null, false))
				.extracting(Item::getName)
				.containsExactly("Expired", "Redeemed", "Future");
	}

	@Test
	void activeOnlyKeepsAnItemThatExpiresToday() {
		repository.save(item("Today", TODAY));

		assertThat(find(null, true)).extracting(Item::getName).containsExactly("Today");
	}

	@Test
	void activeOnlyDropsAnItemThatExpiredYesterday() {
		repository.save(item("Yesterday", TODAY.minusDays(1)));

		assertThat(find(null, true)).isEmpty();
	}

	@Test
	void activeOnlyDropsARedeemedItemWithAFutureDate() {
		repository.save(redeemedItem("Redeemed", Category.GIFT_CARD, TODAY.plusDays(10)));

		assertThat(find(null, true)).isEmpty();
	}

	@Test
	void activeOnlyDropsARedeemedItemThatIsAlsoExpired() {
		repository.save(redeemedItem("Redeemed and expired", Category.GIFT_CARD, TODAY.minusDays(10)));

		assertThat(find(null, true)).isEmpty();
	}

	@Test
	void activeOnlyKeepsItemsExpiringIn30And31Days() {
		repository.save(item("In 31 days", TODAY.plusDays(31)));
		repository.save(item("In 30 days", TODAY.plusDays(30)));

		assertThat(find(null, true))
				.extracting(Item::getName)
				.containsExactly("In 30 days", "In 31 days");
	}

	@Test
	void activeOnlyReturnsExactlyTheActiveItemsInDateOrder() {
		repository.save(item("In 40 days", TODAY.plusDays(40)));
		repository.save(item("Expired", TODAY.minusDays(3)));
		repository.save(item("In 5 days", TODAY.plusDays(5)));
		repository.save(redeemedItem("Redeemed", Category.GIFT_CARD, TODAY.plusDays(2)));
		repository.save(item("Today", TODAY));

		assertThat(find(null, true))
				.extracting(Item::getName)
				.containsExactly("Today", "In 5 days", "In 40 days");
	}

	@Test
	void categoryOnlyReturnsThatCategoryIncludingRedeemedAndExpired() {
		repository.save(item("Gift active", Category.GIFT_CARD, TODAY.plusDays(20)));
		repository.save(item("Gift expired", Category.GIFT_CARD, TODAY.minusDays(5)));
		repository.save(redeemedItem("Gift redeemed", Category.GIFT_CARD, TODAY.plusDays(3)));
		repository.save(item("Insurance", Category.INSURANCE, TODAY.plusDays(1)));
		repository.save(item("Rent", Category.RENT, TODAY.plusDays(2)));

		assertThat(find(Category.GIFT_CARD, false))
				.extracting(Item::getName)
				.containsExactly("Gift expired", "Gift redeemed", "Gift active");
	}

	@Test
	void categoryWithNoRowsReturnsAnEmptyList() {
		repository.save(item("Gift", Category.GIFT_CARD, TODAY.plusDays(20)));

		assertThat(find(Category.RENT, false)).isEmpty();
	}

	@Test
	void categoryAndActiveOnlyReturnsOnlyActiveItemsOfThatCategory() {
		repository.save(item("Insurance in 20 days", Category.INSURANCE, TODAY.plusDays(20)));
		repository.save(item("Insurance today", Category.INSURANCE, TODAY));
		repository.save(item("Insurance expired", Category.INSURANCE, TODAY.minusDays(1)));
		repository.save(redeemedItem("Insurance redeemed", Category.INSURANCE, TODAY.plusDays(10)));
		repository.save(item("Gift active", Category.GIFT_CARD, TODAY.plusDays(5)));

		assertThat(find(Category.INSURANCE, true))
				.extracting(Item::getName)
				.containsExactly("Insurance today", "Insurance in 20 days");
	}

	@Test
	void categoryAndActiveOnlyThatMatchNothingReturnsEmptyList() {
		repository.save(item("Insurance expired", Category.INSURANCE, TODAY.minusDays(1)));
		repository.save(redeemedItem("Insurance redeemed", Category.INSURANCE, TODAY.plusDays(10)));
		repository.save(item("Gift active", Category.GIFT_CARD, TODAY.plusDays(5)));

		assertThat(find(Category.INSURANCE, true)).isEmpty();
	}

	@Test
	void activeOnlyFalseBehavesLikeNoFilter() {
		repository.save(item("Future", TODAY.plusDays(40)));
		repository.save(item("Expired", TODAY.minusDays(10)));
		repository.save(redeemedItem("Redeemed", Category.RENT, TODAY.plusDays(5)));

		assertThat(find(null, false))
				.extracting(Item::getName)
				.containsExactly("Expired", "Redeemed", "Future");
	}

	private List<Item> find(Category category, boolean activeOnly) {
		return repository.findAll(
				ItemSpecifications.matching(category, activeOnly, TODAY),
				Sort.by(Sort.Direction.ASC, "expirationDate"));
	}

	private Item item(String name, LocalDate expirationDate) {
		return new Item(Category.GIFT_CARD, name, expirationDate, false);
	}

	private Item item(String name, Category category, LocalDate expirationDate) {
		return new Item(category, name, expirationDate, false);
	}

	private Item redeemedItem(String name, Category category, LocalDate expirationDate) {
		Item redeemedItem = item(name, category, expirationDate);
		redeemedItem.setRedeemed(true);
		return redeemedItem;
	}

}
