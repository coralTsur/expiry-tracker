package com.coral.expirytracker.item;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import jakarta.persistence.criteria.Predicate;

import org.springframework.data.jpa.domain.Specification;

/**
 * The one server-side definition of "redeemed or expired" (spec section 5).
 * An item is active when redeemed = false AND expirationDate >= today.
 * An item that expires today is still active.
 *
 * Keep in sync with isRedeemedOrExpired in frontend/src/utils/itemStatus.js,
 * the same way EXPIRING_SOON_DAYS is kept in sync on both sides.
 */
public final class ItemSpecifications {

	private ItemSpecifications() {
	}

	/**
	 * Builds the WHERE condition for the items list.
	 * category null means no category condition. activeOnly false means no active condition.
	 * With neither set, the condition is empty and every row matches.
	 */
	public static Specification<Item> matching(Category category, boolean activeOnly, LocalDate today) {
		return (root, query, cb) -> {
			List<Predicate> conditions = new ArrayList<>();

			if (category != null) {
				conditions.add(cb.equal(root.get("category"), category));
			}
			if (activeOnly) {
				conditions.add(cb.isFalse(root.get("redeemed")));
				conditions.add(cb.greaterThanOrEqualTo(root.<LocalDate>get("expirationDate"), today));
			}

			return cb.and(conditions.toArray(new Predicate[0]));
		};
	}

}
