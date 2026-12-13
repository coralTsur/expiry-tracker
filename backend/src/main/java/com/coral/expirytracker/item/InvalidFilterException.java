package com.coral.expirytracker.item;

// Thrown when a filter value of GET /api/items is not valid. It carries only a message, so the handler
// answers 400 without fieldErrors (spec section 8, errors).
public class InvalidFilterException extends RuntimeException {

	public InvalidFilterException(String message) {
		super(message);
	}

}
