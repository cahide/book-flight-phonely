# Nova Air Voice Assistant API Guide

## Overview

This is a mock API for a Nova Air voice assistant built on Phonely. It handles flight searches, bookings, customer support, and policy inquiries.

## Running the Server

```bash
npm install
npm start
```

Server runs on `http://localhost:3000`

## Endpoints

### 1. Health Check

**Endpoint:** `GET /health`

**Purpose:** Verify the API is running

**Response:**

```json
{
  "status": "ok",
  "service": "Nova Air mock API"
}
```

---

### 2. Resolve Airport

**Endpoint:** `POST /resolve-airport`

**Purpose:** Convert city name, airport name, or IATA code to standard IATA code

**Request:**

```json
{
  "input": "Los Angeles"
}
```

**Response (Success):**

```json
{
  "input": "Los Angeles",
  "city_name": "Los Angeles",
  "airport_name": "Los Angeles International Airport",
  "iata_code": "LAX",
  "message": "I found Los Angeles International Airport in Los Angeles with code LAX."
}
```

**Response (Error 404):**

```json
{
  "error": "UNKNOWN_AIRPORT",
  "message": "I could not find the airport for \"XYZ\". Please try: a city name (like \"Los Angeles\"), an airport name (like \"JFK\"), or an IATA code (like \"LAX\").",
  "input": "XYZ"
}
```

**Accepted Inputs:**

- City names: "Los Angeles", "New York", "Toronto"
- Airport names: "JFK", "LAX", "Vancouver International"
- IATA codes: "LAX", "JFK", "YVR"

---

### 3. Search Flights

**Endpoint:** `POST /search-flights`

**Purpose:** Find available flights for a route and date

**Request:**

```json
{
  "from": "LAX",
  "to": "JFK",
  "date": "2026-06-15"
}
```

**Response (Success):**

```json
{
  "from_iata": "LAX",
  "to_iata": "JFK",
  "travel_date": "2026-06-15",
  "flights_found": 5,
  "flights": [
    {
      "flight_id": "NV102",
      "airline": "Nova Air",
      "flight_number": "NV102",
      "from_iata": "LAX",
      "to_iata": "JFK",
      "travel_date": "2026-06-15",
      "departure_time": "08:30",
      "arrival_time": "16:55",
      "price_usd": 249,
      "fare_type": "Economy",
      "seats_available": 9
    }
    // ... up to 5 flights
  ]
}
```

**Response (No Route - Error 404):**

```json
{
  "error": "NO_ROUTE_AVAILABLE",
  "message": "Nova Air does not currently operate flights from JFK to LAX. Please try a different route."
}
```

**Response (Route Exists but No Flights on Date - Error 404):**

```json
{
  "error": "NO_FLIGHTS_AVAILABLE",
  "message": "No flights are available from LAX to JFK on 2026-06-30. Please try a different date."
}
```

**Response (Unknown Airport - Error 404):**

```json
{
  "error": "UNKNOWN_DEPARTURE_AIRPORT",
  "message": "I could not find the departure airport: AAL. Please try another city or airport code."
}
```

**Response (Invalid Date - Error 400):**

```json
{
  "error": "INVALID_DATE",
  "message": "Travel date must be today or within one year from today."
}
```

**Date Formats Supported:**

- `YYYY-MM-DD` (e.g., "2026-06-15")
- `DD/MM/YYYY` (e.g., "15/06/2026")
- Natural dates (e.g., "June 15, 2026", "tomorrow")

**Test Cases:**

- ✅ LAX → JFK on 2026-06-15: Multiple flights available
- ❌ JFK → LAX: NO_ROUTE_AVAILABLE
- ❌ AAL → YVR: NO_ROUTE_AVAILABLE (unknown airports)
- ❌ LAX → JFK on 2026-12-25: NO_FLIGHTS_AVAILABLE (date without flights)

---

### 4. Create Booking

**Endpoint:** `POST /create-booking`

**Purpose:** Create a confirmed booking for a passenger

**Request:**

```json
{
  "flight_id": "NV102",
  "passenger_name": "Jane Smith",
  "phone_number": "+1-555-1234567",
  "email_address": "jane@example.com"
}
```

**Note:** Provide at least ONE contact method (phone OR email). Phone must be in format `+1XXXXXXXXXX` for US numbers.

**Response (Success - SMS):**

```json
{
  "status": "CONFIRMED",
  "confirmation_status": "SENT",
  "delivery_method": "SMS",
  "delivery_contact": "+1-555-1234567",
  "confirmation_number": "NVDC044C",
  "passenger_name": "Jane Smith",
  "phone_number": "+1-555-1234567",
  "email_address": "jane@example.com",
  "flight": {
    "flight_id": "NV102",
    "flight_number": "NV102",
    "from_iata": "LAX",
    "to_iata": "JFK",
    "travel_date": "2026-06-15",
    "departure_time": "08:30",
    "arrival_time": "16:55",
    "price_usd": 249,
    "fare_type": "Economy",
    "seats_available": 9
  },
  "booking_summary": "Your booking with Nova Air is confirmed. Your confirmation number is NVDC044C. You are booked on Nova Air flight NV102 from LAX to JFK on 2026-06-15, departing at 08:30 and arriving at 16:55. I've sent the confirmation by text message.",
  "message": "Perfect! Your booking is confirmed, Jane Smith. Your confirmation number is NVDC044C. You'll receive a text confirmation shortly."
}
```

**Response (Success - Email):**

```json
{
  "delivery_method": "EMAIL",
  "delivery_contact": "jane@example.com",
  // ... rest of response
  "message": "Perfect! Your booking is confirmed, Jane Smith. Your confirmation number is NVDC044C. You'll receive a email confirmation shortly."
}
```

**Response (Missing Details - Error 400):**

```json
{
  "error": "MISSING_PASSENGER_DETAILS",
  "message": "Flight selection and passenger name are required."
}
```

**Response (Invalid Contact - Error 400):**

```json
{
  "error": "MISSING_VALID_CONTACT",
  "message": "A valid US phone number starting with +1 or a valid email address is required."
}
```

**Response (Flight Not Found - Error 404):**

```json
{
  "error": "FLIGHT_NOT_FOUND",
  "message": "The selected flight was not found. Please verify the flight number and try again."
}
```

**Response (No Seats - Error 400):**

```json
{
  "error": "NO_SEATS_AVAILABLE",
  "message": "Unfortunately, there are no more seats available on this flight."
}
```

**Contact Methods:**

- **SMS:** US phone number in format `+1XXXXXXXXXX` (10 digits)
- **Email:** Valid email address `name@domain.com`
- If both provided, SMS takes priority
- If neither provided or invalid, request fails

---

### 5. Send Confirmation

**Endpoint:** `POST /send-confirmation`

**Purpose:** Resend booking confirmation to customer

**Request:**

```json
{
  "confirmation_number": "NVDC044C"
}
```

**Response (Success):**

```json
{
  "status": "SENT",
  "delivery_method": "EMAIL",
  "delivery_contact": "jane@example.com",
  "confirmation_number": "NVDC044C",
  "flight_number": "NV102",
  "message": "Confirmation sent! Your Nova Air flight NV102 from LAX to JFK details have been sent by EMAIL.",
  "booking_summary": "Your Nova Air confirmation has been sent by email. Your confirmation number is NVDC044C."
}
```

**Response (Not Found - Error 404):**

```json
{
  "error": "BOOKING_NOT_FOUND",
  "message": "Booking was not found. Please verify your confirmation number."
}
```

---

### 6. Ask Policy

**Endpoint:** `POST /ask-policy`

**Purpose:** Answer customer questions about Nova Air policies

**Request:**

```json
{
  "question": "What is your refund policy?"
}
```

**Response:**

```json
{
  "question": "What is your refund policy?",
  "matched_topic": "refund",
  "policy_information": "Refund Policy:\nCustomers may cancel...",
  "message": "Here's Nova Air's policy regarding refund: Customers may cancel a booking within 24 hours of purchase for a full refund if the flight departure is at least 7 days away."
}
```

**Supported Topics:**

- **Refund:** "What's your refund policy?", "Can I get my money back?", "How do I cancel?"
- **Change:** "Can I change my flight?", "Can I reschedule?", "Can I modify my booking?"
- **Same-day changes:** "Can I change today?", "What's your same-day policy?"
- **No-show:** "What happens if I don't show up?", "No-show policy"
- **Support transfers:** "Medical emergency", "Pet travel", "Unaccompanied minor", "Group travel"

---

### 7. Request Transfer

**Endpoint:** `POST /request-transfer`

**Purpose:** Transfer customer to support for special cases

**Request:**

```json
{
  "reason": "medical emergency",
  "passenger_name": "John Doe",
  "confirmation_number": "NVDC044C"
}
```

**Response (Success):**

```json
{
  "status": "TRANSFER_INITIATED",
  "message": "Thank you John Doe. Your call is being transferred to Nova Air customer support to help with your medical emergency. Please stay on the line.",
  "transfer_details": {
    "department": "Customer Support",
    "reason": "medical emergency",
    "timestamp": "2026-05-24T10:30:00.000Z",
    "passenger_name": "John Doe",
    "confirmation_number": "NVDC044C",
    "estimated_wait": "2-3 minutes"
  },
  "support_phone": "+1-800-NOVA-AIR (Note: This is a mock transfer. In production, this would route to actual support.)"
}
```

**Response (Invalid Reason - Error 400):**

```json
{
  "error": "INVALID_TRANSFER_REASON",
  "message": "This issue can typically be resolved through our automated system. Please describe your issue more specifically if you need support."
}
```

**Valid Transfer Reasons:**

- Medical emergency
- Refund issues
- Pet travel
- Unaccompanied minor
- Group travel
- Payment disputes
- Name corrections
- Special assistance needs
- Complicated changes or reschedules

---

## Error Status Codes

| Code | Meaning     | Example                                 |
| ---- | ----------- | --------------------------------------- |
| 200  | Success     | Flight found, booking created           |
| 400  | Bad Request | Missing required fields, invalid format |
| 404  | Not Found   | Unknown airport, no flights, no booking |

---

## Phonely Integration Tips

1. **Order of Operations for Booking:**
   - Call `/resolve-airport` for departure and destination (optional if using IATA codes)
   - Call `/search-flights` to get available options
   - Have user select a flight
   - Collect passenger name and contact info
   - Call `/create-booking` to confirm

2. **Error Handling:**
   - Always check the error field in responses
   - Use error messages directly in voice responses
   - For 404 errors, suggest alternatives (different dates, routes)
   - For contact info errors, clarify format requirements

3. **Date Handling:**
   - Accept natural language dates and convert to YYYY-MM-DD
   - Validate dates are within 1 year from today
   - Show travel date to user for confirmation

4. **Phone Numbers:**
   - US phone numbers MUST be in format: `+1XXXXXXXXXX` (11 characters total, starting with +1)
   - Non-US numbers should use email instead
   - Always validate before sending to API

5. **Voice Response Best Practices:**
   - Use the `message` field in responses
   - Include confirmation numbers clearly
   - Repeat flight details for confirmation
   - Confirm delivery method (SMS vs Email)

---

## Test Scenarios

### Successful Flight Search

```bash
curl -X POST http://localhost:3000/search-flights \
  -H "Content-Type: application/json" \
  -d '{"from": "Los Angeles", "to": "New York", "date": "2026-06-15"}'
```

### Route Not Available

```bash
curl -X POST http://localhost:3000/search-flights \
  -H "Content-Type: application/json" \
  -d '{"from": "JFK", "to": "LAX", "date": "2026-06-15"}'
```

Expected: `NO_ROUTE_AVAILABLE`

### Unknown Airport

```bash
curl -X POST http://localhost:3000/search-flights \
  -H "Content-Type: application/json" \
  -d '{"from": "AAL", "to": "YVR", "date": "2026-06-15"}'
```

Expected: `NO_ROUTE_AVAILABLE` (both are unknown)

### Successful Booking

```bash
curl -X POST http://localhost:3000/create-booking \
  -H "Content-Type: application/json" \
  -d '{
    "flight_id": "NV102",
    "passenger_name": "Jane Smith",
    "email_address": "jane@example.com"
  }'
```

### Request Support Transfer

```bash
curl -X POST http://localhost:3000/request-transfer \
  -H "Content-Type: application/json" \
  -d '{
    "reason": "medical emergency",
    "passenger_name": "John Doe"
  }'
```

---

## Available Flights

The system includes flights between:

- **LAX** ↔ **JFK** (11 flights)
- **LAX** ↔ **SFO** (8 flights)
- **SFO** ↔ **JFK** (8 flights)
- **SFO** ↔ **YVR** (8 flights)
- **SEA** ↔ **LAX** (8 flights)
- **SEA** ↔ **YVR** (6 flights)

All flights are between 2026-06-15 and 2026-06-18.

---

## Supported Cities & Airports

100+ major airports supported including:

- US: LAX, JFK, SFO, ORD, DFW, DEN, SEA, ATL, MIA, BOS, PHX, LAS, etc.
- Canada: YVR, YYZ, YUL, YYC

---

## Notes for Developers

- All timestamps in ISO 8601 format
- Prices in USD
- All IATA codes returned in uppercase
- Confirmation numbers format: `NV` + 6 random hex characters
- Phone number format must be: `+1XXXXXXXXXX` (with country code)
- Email validation: basic format check (user@domain.com)
