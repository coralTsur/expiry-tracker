package com.coral.expirytracker.acceptance;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.coral.expirytracker.item.Category;
import com.coral.expirytracker.item.Item;
import com.coral.expirytracker.item.ItemRepository;

/**
 * Acceptance tests for the items filter: GET /api/items?category=...&activeOnly=...
 *
 * Black-box: the tests talk to the running application only through HTTP (MockMvc) and the JSON contract of
 * Design section 3. The real service, controller and an empty in-memory H2 database are used, so nothing is mocked.
 * The only classes used from the production code are the ones that already exist (Item, Category, ItemRepository),
 * and only to put rows in the database. POST cannot create an expired item (spec section 5), so the repository
 * is the only way to seed expired rows.
 *
 * "Today" is fixed to 2030-01-15 by a fixed Clock, so the tests give the same result on any day.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ItemsFilterAcceptanceTest {

	// Spec section 8, errors: exact texts.
	private static final String CATEGORY_INVALID = "הקטגוריה שנבחרה אינה חוקית";
	private static final String ACTIVE_ONLY_INVALID = "הערך של activeOnly חייב להיות true או false";

	private static final LocalDate TODAY = LocalDate.of(2030, 1, 15);

	// Names say what each row is. All expiration dates are different, so the sort order is never a tie.
	private static final String GIFT_EXPIRED = "gift-expired";
	private static final String INS_REDEEMED_EXPIRED = "ins-redeemed-expired";
	private static final String INS_YESTERDAY = "ins-yesterday";
	private static final String INS_TODAY = "ins-today";
	private static final String GIFT_IN_30 = "gift-in-30-days";
	private static final String GIFT_IN_31 = "gift-in-31-days";
	private static final String GIFT_REDEEMED_FUTURE = "gift-redeemed-future";
	private static final String INS_VALID = "ins-valid";
	private static final String OTHER_VALID = "other-valid";

	/** Replaces the real clock with a fixed one. @Primary makes Spring choose it when two Clock beans exist. */
	@TestConfiguration
	static class FixedClockConfig {

		@Bean
		@Primary
		Clock fixedClock() {
			// Noon in Asia/Jerusalem, the zone the application uses (ClockConfig), on the fixed day.
			ZoneId zone = ZoneId.of("Asia/Jerusalem");
			return Clock.fixed(Instant.parse("2030-01-15T10:00:00Z"), zone);
		}

	}

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ItemRepository repository;

	@BeforeEach
	void seed() {
		repository.deleteAll();
		repository.save(item(Category.GIFT_CARD, GIFT_EXPIRED, TODAY.minusDays(10), false));
		repository.save(item(Category.INSURANCE, INS_REDEEMED_EXPIRED, TODAY.minusDays(5), true));
		repository.save(item(Category.INSURANCE, INS_YESTERDAY, TODAY.minusDays(1), false));
		repository.save(item(Category.INSURANCE, INS_TODAY, TODAY, false));
		Item fullGiftCard = item(Category.GIFT_CARD, GIFT_IN_30, TODAY.plusDays(30), false);
		fullGiftCard.setAmount(new BigDecimal("200.00"));
		fullGiftCard.setCurrentAmount(new BigDecimal("150.00"));
		fullGiftCard.setLastFourDigits("1234");
		fullGiftCard.setAcceptedStores("Shufersal, Rami Levy");
		fullGiftCard.setReminderEnabled(true);
		fullGiftCard.setDaysBeforeReminder(14);
		repository.save(fullGiftCard);
		repository.save(item(Category.GIFT_CARD, GIFT_IN_31, TODAY.plusDays(31), false));
		repository.save(item(Category.GIFT_CARD, GIFT_REDEEMED_FUTURE, TODAY.plusDays(60), true));
		repository.save(item(Category.INSURANCE, INS_VALID, TODAY.plusDays(100), false));
		repository.save(item(Category.OTHER, OTHER_VALID, TODAY.plusDays(200), false));
	}

	// ---- Success cases ----

	@Test
	void ac1_noParameters_returnsAllItemsSortedByExpirationDate() throws Exception {
		mockMvc.perform(get("/api/items"))
				.andExpect(status().isOk())
				.andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
				.andExpect(jsonPath("$.length()").value(9))
				.andExpect(jsonPath("$[*].name").value(contains(
						GIFT_EXPIRED, INS_REDEEMED_EXPIRED, INS_YESTERDAY, INS_TODAY,
						GIFT_IN_30, GIFT_IN_31, GIFT_REDEEMED_FUTURE, INS_VALID, OTHER_VALID)));
	}

	@Test
	void ac2_filterByGiftCard_listsOnlyGiftCardsIncludingRedeemedAndExpired() throws Exception {
		mockMvc.perform(get("/api/items").param("category", "GIFT_CARD"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[*].category").value(org.hamcrest.Matchers.everyItem(
						org.hamcrest.Matchers.equalTo("GIFT_CARD"))))
				.andExpect(jsonPath("$[*].name").value(contains(
						GIFT_EXPIRED, GIFT_IN_30, GIFT_IN_31, GIFT_REDEEMED_FUTURE)));
	}

	@Test
	void ac2_filterByEachOfTheFiveCategories_isAccepted() throws Exception {
		for (String category : new String[] { "GIFT_CARD", "INSURANCE", "RENT", "CAR_TEST", "OTHER" }) {
			mockMvc.perform(get("/api/items").param("category", category))
					.andExpect(status().isOk());
		}
	}

	@Test
	void ac3_categoryWithNoItems_returns200AndEmptyList() throws Exception {
		mockMvc.perform(get("/api/items").param("category", "RENT"))
				.andExpect(status().isOk())
				.andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
				.andExpect(jsonPath("$").isArray())
				.andExpect(jsonPath("$").isEmpty());
	}

	@Test
	void ac4_activeOnly_doesNotReturnRedeemedItemWithFutureDate() throws Exception {
		mockMvc.perform(get("/api/items").param("activeOnly", "true"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[*].name").value(not(hasItem(GIFT_REDEEMED_FUTURE))));
	}

	@Test
	void ac5_activeOnly_doesNotReturnItemThatExpiredYesterday() throws Exception {
		mockMvc.perform(get("/api/items").param("activeOnly", "true"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[*].name").value(not(hasItem(INS_YESTERDAY))))
				.andExpect(jsonPath("$[*].name").value(not(hasItem(GIFT_EXPIRED))));
	}

	@Test
	void ac6_activeOnly_returnsItemThatExpiresToday() throws Exception {
		mockMvc.perform(get("/api/items").param("activeOnly", "true"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[*].name").value(hasItem(INS_TODAY)))
				.andExpect(jsonPath("$[?(@.name=='" + INS_TODAY + "')].expirationDate").value(contains("2030-01-15")));
	}

	@Test
	void ac7_activeOnly_returnsItemsExpiringIn30And31Days() throws Exception {
		mockMvc.perform(get("/api/items").param("activeOnly", "true"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[*].name").value(hasItem(GIFT_IN_30)))
				.andExpect(jsonPath("$[*].name").value(hasItem(GIFT_IN_31)));
	}

	@Test
	void ac8_activeOnly_doesNotReturnRedeemedItemThatIsAlsoExpired() throws Exception {
		mockMvc.perform(get("/api/items").param("activeOnly", "true"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[*].name").value(not(hasItem(INS_REDEEMED_EXPIRED))));
	}

	@Test
	void ac4to8_activeOnly_returnsExactlyTheActiveItemsInOrder() throws Exception {
		mockMvc.perform(get("/api/items").param("activeOnly", "true"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[*].name").value(contains(
						INS_TODAY, GIFT_IN_30, GIFT_IN_31, INS_VALID, OTHER_VALID)));
	}

	@Test
	void ac9_activeOnlyFalse_returnsTheSameAsNoParameters() throws Exception {
		mockMvc.perform(get("/api/items").param("activeOnly", "false"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.length()").value(9))
				.andExpect(jsonPath("$[*].name").value(contains(
						GIFT_EXPIRED, INS_REDEEMED_EXPIRED, INS_YESTERDAY, INS_TODAY,
						GIFT_IN_30, GIFT_IN_31, GIFT_REDEEMED_FUTURE, INS_VALID, OTHER_VALID)));
	}

	@Test
	void ac9_activeOnlyFalseWithCategory_filtersOnlyByCategory() throws Exception {
		mockMvc.perform(get("/api/items").param("category", "INSURANCE").param("activeOnly", "false"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[*].name").value(contains(
						INS_REDEEMED_EXPIRED, INS_YESTERDAY, INS_TODAY, INS_VALID)));
	}

	@Test
	void ac10_insuranceAndActiveOnly_returnsOnlyActiveInsuranceInOrder() throws Exception {
		mockMvc.perform(get("/api/items").param("category", "INSURANCE").param("activeOnly", "true"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[*].name").value(contains(INS_TODAY, INS_VALID)));
	}

	@Test
	void ac10_combinationThatMatchesNothing_returnsEmptyList() throws Exception {
		repository.deleteAll();
		repository.save(item(Category.RENT, "rent-expired", TODAY.minusDays(3), false));

		mockMvc.perform(get("/api/items").param("category", "RENT").param("activeOnly", "true"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$").isArray())
				.andExpect(jsonPath("$").isEmpty());
	}

	// ---- AC-11a: invalid category ----

	@ParameterizedTest
	@ValueSource(strings = { "FOOD", "gift_card", "Gift_Card", "GIFT CARD", " GIFT_CARD", "GIFT_CARD ", "",
			"GIFT_CARD' OR '1'='1", "GIFT_CARD;DROP TABLE items" })
	void ac11a_invalidCategory_returns400WithFixedMessageAndNoFieldErrors(String value) throws Exception {
		assertCategoryRejected(mockMvc.perform(get("/api/items").param("category", value)));
	}

	@Test
	void ac11a_emptyCategoryInTheUrl_returns400() throws Exception {
		assertCategoryRejected(mockMvc.perform(get("/api/items?category=")));
	}

	@Test
	void ac11a_repeatedCategoryParameter_returns400() throws Exception {
		assertCategoryRejected(mockMvc.perform(get("/api/items").param("category", "GIFT_CARD", "INSURANCE")));
	}

	@Test
	void ac11a_invalidCategoryWithValidActiveOnly_returnsTheCategoryMessage() throws Exception {
		assertCategoryRejected(mockMvc.perform(get("/api/items").param("category", "FOOD").param("activeOnly", "true")));
	}

	// ---- AC-11b: invalid activeOnly ----

	@ParameterizedTest
	@ValueSource(strings = { "maybe", "1", "0", "TRUE", "True", "FALSE", " true", "true ", "yes", "on", "",
			"true' OR '1'='1" })
	void ac11b_invalidActiveOnly_returns400WithFixedMessageAndNoFieldErrors(String value) throws Exception {
		assertActiveOnlyRejected(mockMvc.perform(get("/api/items").param("activeOnly", value)));
	}

	@Test
	void ac11b_emptyActiveOnlyInTheUrl_returns400() throws Exception {
		assertActiveOnlyRejected(mockMvc.perform(get("/api/items?activeOnly=")));
	}

	@Test
	void ac11b_repeatedActiveOnlyParameter_returns400() throws Exception {
		assertActiveOnlyRejected(mockMvc.perform(get("/api/items").param("activeOnly", "true", "false")));
	}

	@Test
	void ac11b_invalidActiveOnlyWithValidCategory_returnsTheActiveOnlyMessage() throws Exception {
		assertActiveOnlyRejected(
				mockMvc.perform(get("/api/items").param("category", "GIFT_CARD").param("activeOnly", "maybe")));
	}

	// ---- AC-11c: both invalid ----

	@Test
	void ac11c_bothInvalid_returnsOnlyTheCategoryMessage() throws Exception {
		assertCategoryRejected(mockMvc.perform(get("/api/items").param("category", "FOOD").param("activeOnly", "maybe")));
	}

	// ---- AC-11d: no side effects ----

	@Test
	void ac11d_afterA400_noItemChangedAndTheNextCallReturnsTheSameList() throws Exception {
		String before = mockMvc.perform(get("/api/items")).andReturn().getResponse().getContentAsString();
		long countBefore = repository.count();

		mockMvc.perform(get("/api/items").param("category", "FOOD")).andExpect(status().isBadRequest());
		mockMvc.perform(get("/api/items").param("activeOnly", "maybe")).andExpect(status().isBadRequest());
		mockMvc.perform(get("/api/items").param("category", "FOOD").param("activeOnly", "maybe"))
				.andExpect(status().isBadRequest());

		String after = mockMvc.perform(get("/api/items")).andReturn().getResponse().getContentAsString();
		org.assertj.core.api.Assertions.assertThat(repository.count()).isEqualTo(countBefore);
		org.assertj.core.api.Assertions.assertThat(after).isEqualTo(before);
	}

	@Test
	void ac11d_validFilteredRequests_neverChangeOrDeleteAnItem() throws Exception {
		String before = mockMvc.perform(get("/api/items")).andReturn().getResponse().getContentAsString();

		mockMvc.perform(get("/api/items").param("category", "GIFT_CARD").param("activeOnly", "true"))
				.andExpect(status().isOk());
		mockMvc.perform(get("/api/items").param("activeOnly", "true")).andExpect(status().isOk());

		String after = mockMvc.perform(get("/api/items")).andReturn().getResponse().getContentAsString();
		org.assertj.core.api.Assertions.assertThat(after).isEqualTo(before);
	}

	// ---- AC-12: response shape ----

	@Test
	void ac12_filteredItems_haveExactlyTheSame11FieldsAsToday() throws Exception {
		mockMvc.perform(get("/api/items").param("category", "GIFT_CARD").param("activeOnly", "true"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[0].name").value(GIFT_IN_30))
				.andExpect(jsonPath("$[0].length()").value(11))
				.andExpect(jsonPath("$[0].id").isNumber())
				.andExpect(jsonPath("$[0].category").value("GIFT_CARD"))
				.andExpect(jsonPath("$[0].expirationDate").value("2030-02-14"))
				.andExpect(jsonPath("$[0].amount").value(200.0))
				.andExpect(jsonPath("$[0].currentAmount").value(150.0))
				.andExpect(jsonPath("$[0].lastFourDigits").value("1234"))
				.andExpect(jsonPath("$[0].acceptedStores").value("Shufersal, Rami Levy"))
				.andExpect(jsonPath("$[0].reminderEnabled").value(true))
				.andExpect(jsonPath("$[0].daysBeforeReminder").value(14))
				.andExpect(jsonPath("$[0].redeemed").value(false));
	}

	@Test
	void ac12_everyFilterCombination_keepsTheSameFieldCount() throws Exception {
		String[][] combinations = { {}, { "category", "OTHER" }, { "activeOnly", "true" },
				{ "category", "INSURANCE", "activeOnly", "true" } };
		for (String[] combination : combinations) {
			var request = get("/api/items");
			for (int i = 0; i < combination.length; i += 2) {
				request.param(combination[i], combination[i + 1]);
			}
			mockMvc.perform(request)
					.andExpect(status().isOk())
					.andExpect(jsonPath("$[0].length()").value(11));
		}
	}

	// ---- AC-13: other endpoints unchanged ----

	@Test
	void ac13_expiringSoon_isUnchanged() throws Exception {
		mockMvc.perform(get("/api/items/expiring-soon"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[*].name").value(contains(INS_TODAY, GIFT_IN_30)));
	}

	@Test
	void ac13_expiringSoon_ignoresFilterParameters() throws Exception {
		mockMvc.perform(get("/api/items/expiring-soon").param("category", "FOOD").param("activeOnly", "maybe"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[*].name").value(contains(INS_TODAY, GIFT_IN_30)));
	}

	@Test
	void ac13_getById_isUnchanged() throws Exception {
		Long id = repository.findAll().stream()
				.filter(i -> GIFT_IN_30.equals(i.getName())).findFirst().orElseThrow().getId();

		mockMvc.perform(get("/api/items/" + id))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.length()").value(11))
				.andExpect(jsonPath("$.name").value(GIFT_IN_30));
	}

	@Test
	void ac13_getById_unknownId_stillReturns404WithItsOwnMessage() throws Exception {
		mockMvc.perform(get("/api/items/999999"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.status").value(404))
				.andExpect(jsonPath("$.error").value("Not Found"))
				.andExpect(jsonPath("$.message").value("פריט 999999 לא נמצא"))
				.andExpect(jsonPath("$.fieldErrors").doesNotHaveJsonPath());
	}

	// ---- Other abuse cases from Design section 5 ----

	@Test
	void unknownExtraParameter_isIgnored_asToday() throws Exception {
		mockMvc.perform(get("/api/items").param("sort", "name,desc").param("foo", "bar"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.length()").value(9))
				.andExpect(jsonPath("$[0].name").value(GIFT_EXPIRED));
	}

	@Test
	void invalidFilter_responseDoesNotLeakInternals() throws Exception {
		mockMvc.perform(get("/api/items").param("category", "FOOD"))
				.andExpect(status().isBadRequest())
				.andExpect(content().string(not(containsString("Exception"))))
				.andExpect(content().string(not(containsString("org.springframework"))))
				.andExpect(content().string(not(containsString("at com."))))
				.andExpect(content().string(not(containsString("FOOD"))));
	}

	// ---- Helpers ----

	// The 400 for a bad category: spec section 8, errors. Exactly three fields, and no fieldErrors key at all.
	private void assertCategoryRejected(ResultActions result) throws Exception {
		assertFilterRejected(result, CATEGORY_INVALID);
	}

	private void assertActiveOnlyRejected(ResultActions result) throws Exception {
		assertFilterRejected(result, ACTIVE_ONLY_INVALID);
	}

	private void assertFilterRejected(ResultActions result, String message) throws Exception {
		result.andExpect(status().isBadRequest())
				.andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
				.andExpect(jsonPath("$.length()").value(3))
				.andExpect(jsonPath("$.status").value(400))
				.andExpect(jsonPath("$.error").value("Bad Request"))
				.andExpect(jsonPath("$.message").value(message))
				.andExpect(jsonPath("$.fieldErrors").doesNotHaveJsonPath());
	}

	private static Item item(Category category, String name, LocalDate expirationDate, boolean redeemed) {
		Item item = new Item(category, name, expirationDate, false);
		item.setRedeemed(redeemed);
		return item;
	}

}
