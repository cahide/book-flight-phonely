# Phonely Integration Guide for Nova Air Assistant

## Quick Start

### 1. Setup

- Ensure Node.js and npm are installed
- Run `npm install` in the project directory
- Start server: `npm start`
- Server will be available at `http://localhost:3000`

### 2. Basic Phonely Workflow Structure

```
Start Call
    ↓
Greet User
    ↓
Ask Departure City
    ↓ (Call /resolve-airport)
Ask Destination City
    ↓ (Call /resolve-airport)
Ask Travel Date
    ↓ (Call /search-flights)
Present Flight Options (show 3-5 options)
    ↓
Ask User to Select Flight
    ↓
Confirm Selection with User
    ↓
Ask Passenger Name
    ↓
Ask Contact Info (Phone or Email)
    ↓ (Call /create-booking)
Confirm Booking
    ↓
Offer Additional Options
    ├→ Policy Questions → /ask-policy
    ├→ Support Transfer → /request-transfer
    └→ Another Booking (restart)
```

## API Endpoint Mapping in Phonely

### Configuration

When setting up tools in your Phonely workflow, use these endpoints:

#### Tool 1: Resolve Airport

```
Tool Name: Resolve Airport
Endpoint: POST http://localhost:3000/resolve-airport
Parameters:
  - input (string): What user said for the airport
Parse Response:
  - iata_code: Use in search
  - city_name: Confirm back to user
  - airport_name: Confirm back to user
  - message: Read to user as confirmation
```

**Phonely Block Example:**

```
User Input: "I want to fly from Los Angeles"
Extract: airport_name = "Los Angeles"
→ Call /resolve-airport with {"input": "Los Angeles"}
← Response: {"iata_code": "LAX", "city_name": "Los Angeles", "message": "I found..."}
Response to User: "Great! I found Los Angeles International Airport. Your departure city is LAX."
```

---

#### Tool 2: Search Flights

```
Tool Name: Search Flights
Endpoint: POST http://localhost:3000/search-flights
Parameters:
  - from (string): Departure IATA code (from /resolve-airport)
  - to (string): Destination IATA code (from /resolve-airport)
  - date (string): Travel date in YYYY-MM-DD format
Parse Response:
  - flights_found: Number of available flights
  - flights[]: Array of flight options
Error Handling:
  - NO_ROUTE_AVAILABLE: "Sorry, we don't fly this route"
  - NO_FLIGHTS_AVAILABLE: "No flights on that date, try another day"
  - INVALID_DATE: "Date must be within 1 year"
```

**Phonely Block Example:**

```
Store from_code = "LAX"
Store to_code = "JFK"
Store date = "2026-06-15"
→ Call /search-flights with {from, to, date}
← Response: {"flights_found": 5, "flights": [...]}
Response to User:
  "I found 5 flights from LAX to JFK on June 15th:
   1. Flight NV102, 8:30am, $249
   2. Flight NV220, 12:15pm, $289
   3. Flight NV310, 5:45pm, $329
   Which would you prefer?"
```

---

#### Tool 3: Create Booking

```
Tool Name: Create Booking
Endpoint: POST http://localhost:3000/create-booking
Parameters:
  - flight_id (string): Flight number (e.g., "NV102")
  - passenger_name (string): Full name of passenger
  - phone_number (string): US phone in format +1XXXXXXXXXX
  - email_address (string): Valid email

Note: Provide either phone_number OR email_address (or both)
Parse Response:
  - confirmation_number: Store and read to user
  - delivery_method: Confirm how confirmation will be sent
  - message: Read to user
Error Handling:
  - MISSING_VALID_CONTACT: Ask for phone or email
  - NO_SEATS_AVAILABLE: Offer another flight
  - FLIGHT_NOT_FOUND: Verify flight selection
```

**Phonely Block Example:**

```
Store flight_id = "NV102"
Store passenger_name = "Jane Smith"
Ask: "What's your phone number or email?"
If phone:
  Store phone_number = "+1-555-1234567"
Else if email:
  Store email_address = "jane@example.com"

→ Call /create-booking with {flight_id, passenger_name, phone_number OR email_address}
← Response: {"confirmation_number": "NVDC044C", "message": "Perfect!...", "delivery_method": "EMAIL"}
Response to User:
  "Perfect! Your booking is confirmed, Jane Smith.
   Your confirmation number is N-V-D-C-0-4-4-C.
   You'll receive an email confirmation shortly."
```

---

#### Tool 4: Ask Policy (Optional)

```
Tool Name: Ask Policy
Endpoint: POST http://localhost:3000/ask-policy
Parameters:
  - question (string): What user asked about
Parse Response:
  - matched_topic: Type of policy
  - message: Formatted policy answer
```

**Phonely Block Example:**

```
If user asks about "refund", "change", "policy", etc:
→ Call /ask-policy with {"question": user_input}
← Response: {"matched_topic": "refund", "message": "Here's Nova Air's policy..."}
Response to User: Read the message directly
```

---

#### Tool 4B: Ask Policy - Detailed Integration

```
Tool Name: Ask Policy
Endpoint: POST http://localhost:3000/ask-policy
Parameters:
  - question (string): What user asked about policy
Parse Response:
  - matched_topic: What policy topic was matched
  - message: Formatted policy answer (read to user)
  - policy_information: Full policy text
Error Handling:
  - MISSING_QUESTION: Shouldn't happen, always have question
```

**WORKFLOW PLACEMENT:**
This tool should be called in TWO places:

1. **During Booking Flow (After search results)**
   - After showing flight options
   - Before asking for passenger name
   - If user asks about policies/refunds/changes

2. **Post-Booking (After confirmation)**
   - After confirmation number is generated
   - In the "What else can I help?" section

**Phonely Block Example - During Booking:**

```
AFTER search-flights response:
  SAY: "I found flights. Before you book, do you have any questions about our policies?"
  LISTEN: user_question

  IF user_question contains ["policy", "refund", "change", "cancel"]:
    → Call /ask-policy with {question: user_question}
    ← Response: {"matched_topic": "refund", "message": "Here's..."}
    SAY: response.message

    SAY: "Would you like to proceed with booking one of these flights?"
    LISTEN: yes_no

    IF "yes":
      GOTO PASSENGER_INFO  (continue booking)
    ELSE:
      GOTO DESTINATION  (restart search)
```

**Phonely Block Example - Post-Booking:**

```
AFTER booking confirmation:
  SAY: "Your confirmation number is " + SPELL(confirmation_number)
  SAY: "Is there anything else I can help you with?"
  LISTEN: user_input

  IF "policy" or "refund" or "change" in user_input:
    → Call /ask-policy with {question: user_input}
    ← Response: {...message...}
    SAY: response.message
    GOTO NEXT_OFFER

  ELSE IF "support" or "agent" or "talk to someone":
    GOTO REQUEST_TRANSFER

  ELSE IF "another" or "book":
    GOTO DEPARTURE  (new booking)

  ELSE:
    SAY: "Thank you for booking with Nova Air!"
    END
```

---

#### Tool 5: Request Transfer (Optional)

```
Tool Name: Request Support Transfer
Endpoint: POST http://localhost:3000/request-transfer
Parameters:
  - reason (string): Why they need support
  - passenger_name (string): Name
  - confirmation_number (string): Booking number (if applicable)
Parse Response:
  - status: Should be "TRANSFER_INITIATED"
  - message: Read to user
  - transfer_details: Log these details
Error Handling:
  - INVALID_TRANSFER_REASON: Issue needs agent's judgment, still allow transfer
```

**WORKFLOW PLACEMENT:**
This tool should be called when:

1. User explicitly asks for support/agent
2. User mentions special cases during booking
3. User has issues that can't be resolved by automated system

**Phonely Block Example:**

```
REQUEST_SUPPORT:
  SAY: "I'd be happy to transfer you. Can you briefly describe why you need support?"
  LISTEN: reason

  → Call /request-transfer with {
      reason: reason,
      passenger_name: passenger_name (if available),
      confirmation_number: confirmation_number (if available)
    }

  ← Response: {"status": "TRANSFER_INITIATED", "message": "Thank you..."}
  SAY: response.message
  END
```

**Valid reasons for transfer:**

- Medical emergency
- Pet travel
- Unaccompanied minor
- Group booking
- Payment issues
- Name correction
- Special assistance needed
- Complicated refund case
- Ticket change issues

---

## Common Issues & Solutions

### Issue: Flight search returns wrong direction

**Problem:** User asks for JFK→LAX but system says no flights available
**Solution:** This is correct! The database only has LAX→JFK flights. User must reverse their query.
**Phonely Fix:** Add clarification: "Just to confirm, you want to fly FROM [city1] TO [city2]?"

---

### Issue: Unknown airport error

**Problem:** User says "AAL" and system can't find it
**Solution:** AAL is not in our system. Check spelling or use full airport name.
**Phonely Fix:** In /resolve-airport error handler, suggest: "Did you mean: ATL (Atlanta), AUS (Austin), or another airport?"

---

### Issue: Phone number not accepted

**Problem:** User gives phone number but booking fails with MISSING_VALID_CONTACT
**Solution:** Phone must be in format `+1XXXXXXXXXX` (with country code)
**Phonely Fix:**

```
Parse user phone: "555-1234567"
Format it: "+1" + "555" + "1234567" = "+1-555-1234567"
Store as: "+15551234567" (no hyphens in actual API call)
```

---

### Issue: Email format not working

**Problem:** Booking fails with invalid email
**Solution:** Email must have proper format (name@domain.com)
**Phonely Fix:** Validate before sending:

```
If email doesn't contain "@" and ".", ask again
If email is valid format, send to API
```

---

### Issue: Confirmation number hard to read

**Problem:** User can't remember "NVDC044C"
**Solution:** Spell it out: "N-V-D-C-Zero-4-4-C"
**Phonely Fix:**

```
confirmation_number = "NVDC044C"
Read as: Replace each character:
  N → "N"
  V → "V"
  D → "D"
  C → "C"
  0 → "Zero"
  4 → "Four"
  4 → "Four"
  C → "C"
Result: "N-V-D-C-Zero-Four-Four-C"
```

---

### Issue: Date format confusion

**Problem:** User says "June 15th" but API expects specific format
**Solution:** The server accepts natural language dates and converts them
**Phonely Fix:**

```
User says: "June 15th, 2026"
Send to API: "2026-06-15"
API accepts both:
  - YYYY-MM-DD format
  - DD/MM/YYYY format
  - Natural language parsing
```

---

## Workflow Block Placement Guide (Nereye Koy?)

### Basic Booking Flow - Blok Sırası:

```
1. GREETING
   ↓
2. DEPARTURE CITY
   ├─ SAY: "Where are you flying from?"
   ├─ LISTEN: from_city
   └─ CALL /resolve-airport → Store from_code
   ↓
3. DESTINATION CITY
   ├─ SAY: "Where are you going?"
   ├─ LISTEN: to_city
   └─ CALL /resolve-airport → Store to_code
   ↓
4. TRAVEL DATE
   ├─ SAY: "When do you want to travel?"
   ├─ LISTEN: date
   └─ STORE: date (format as YYYY-MM-DD)
   ↓
5. SEARCH FLIGHTS
   ├─ CALL /search-flights
   ├─ IF error: SAY error message → GOTO 3 (destination)
   └─ ELSE: Show flights
   ↓
6. POLICY QUESTIONS (OPTIONAL - ASK-POLICY ENDPOINT BURADA!)
   ├─ SAY: "Before booking, do you have policy questions?"
   ├─ LISTEN: policy_question
   ├─ IF user asks: CALL /ask-policy
   └─ SAY: response.message
   ↓
7. PASSENGER NAME
   ├─ SAY: "What's the passenger name?"
   ├─ LISTEN: passenger_name
   └─ STORE: passenger_name
   ↓
8. CONTACT INFO
   ├─ SAY: "Phone number or email?"
   ├─ LISTEN: contact
   └─ STORE: phone_number or email_address
   ↓
9. CREATE BOOKING
   ├─ CALL /create-booking
   ├─ IF error: Show error → GOTO 7
   └─ STORE: confirmation_number
   ↓
10. CONFIRMATION
    ├─ SAY: "Your booking is confirmed!"
    └─ SAY: confirmation_number (spelled out)
    ↓
11. NEXT OPTIONS (REQUEST-TRANSFER ENDPOINT BURADA!)
    ├─ SAY: "Anything else I can help with?"
    ├─ LISTEN: choice
    ├─ IF "policy": CALL /ask-policy
    ├─ IF "support": CALL /request-transfer
    ├─ IF "another": GOTO 2
    └─ ELSE: END
```

### Policy Question Block - Phonely Setup:

**Nereye ekle?**
Step 6'ya, flights shown olduktan sonra, passenger name sorusu öncesi

**Phonely Blok Ayarı:**

```
BLOCK NAME: Ask Policy Questions

SAY: "Do you have any questions about our refund, change, or cancellation policies?"

LISTEN: policy_question

IF empty OR "no":
  → Continue to next block (Passenger Name)

ELSE:
  SEND HTTP REQUEST
  ├─ Method: POST
  ├─ URL: http://localhost:3000/ask-policy
  ├─ Headers: {"Content-Type": "application/json"}
  ├─ Body: {"question": policy_question}
  │
  └─ RESPONSE VARIABLES:
      ├─ matched_topic = response.matched_topic
      └─ policy_message = response.message

  SAY: policy_message

  SAY: "Ready to proceed with booking?"
  LISTEN: proceed

  IF "more questions":
    → Loop back to "Ask Policy Questions"
  ELSE:
    → Continue to next block (Passenger Name)
```

### Support Transfer Block - Phonely Setup:

**Nereye ekle?**
Step 11'e, "anything else?" section'ında

**Phonely Blok Ayarı:**

```
BLOCK NAME: Request Support Transfer

SAY: "I can connect you with our support team. What do you need help with?"

LISTEN: support_reason

SEND HTTP REQUEST
├─ Method: POST
├─ URL: http://localhost:3000/request-transfer
├─ Headers: {"Content-Type": "application/json"}
├─ Body: {
    "reason": support_reason,
    "passenger_name": passenger_name,
    "confirmation_number": confirmation_number
  }
│
└─ RESPONSE VARIABLES:
    ├─ transfer_status = response.status
    └─ transfer_message = response.message

IF transfer_status == "TRANSFER_INITIATED":
  SAY: transfer_message
  END CALL
ELSE:
  SAY: "Let me help you with that. Tell me more..."
```

---

## Testing Checklist

- [ ] Server is running (`npm start`)
- [ ] Can resolve airport names to IATA codes
- [ ] Can search for existing routes (LAX→JFK)
- [ ] Returns correct error for non-existent routes (JFK→LAX)
- [ ] Can create booking with email
- [ ] Can create booking with phone number (+1 format)
- [ ] Returns proper confirmation number
- [ ] Can ask policy questions
- [ ] Can request transfer
- [ ] All error messages are voice-friendly

---

## Troubleshooting API Calls

### Test with curl (for debugging)

```bash
# Test airport resolution
curl -X POST http://localhost:3000/resolve-airport \
  -H "Content-Type: application/json" \
  -d '{"input": "Los Angeles"}'

# Test flight search
curl -X POST http://localhost:3000/search-flights \
  -H "Content-Type: application/json" \
  -d '{"from": "LAX", "to": "JFK", "date": "2026-06-15"}'

# Test booking
curl -X POST http://localhost:3000/create-booking \
  -H "Content-Type: application/json" \
  -d '{
    "flight_id": "NV102",
    "passenger_name": "Jane Smith",
    "email_address": "jane@example.com"
  }'
```

### Enable Logging

The API logs all requests to console with:

```
REQUEST BODY: [METHOD] [PATH] [JSON_BODY]
```

Check your server console to see:

- What parameters Phonely is sending
- Any parsing errors
- Validation failures

---

## Best Practices for Voice Experience

1. **Be Clear with Confirmations**
   - "You want to fly from Los Angeles to New York"
   - "Is that correct?"
   - Wait for "yes" before proceeding

2. **Break Info into Chunks**
   - Don't list all 5 flights at once
   - Present 2-3 options with times and prices
   - "Would you like to hear more options?"

3. **Handle Errors Gracefully**
   - Never expose error codes to users
   - Translate: "NO_ROUTE_AVAILABLE" → "Unfortunately, we don't fly that route"
   - Always offer alternatives

4. **Spell Out Important Information**
   - Confirmation numbers: "N-V-D-C..."
   - Phone numbers: "One-5-5-5..."
   - Flight numbers: "N-V-1-0-2"

5. **Confirm Before Processing**
   - Always repeat the flight details
   - Always repeat the passenger name
   - Always confirm the contact method

---

## Required Phonely Tools/Integrations

1. **HTTP Request Tool** - To call API endpoints
2. **JSON Parser** - To extract data from responses
3. **Variable Storage** - To store airport codes, flight selections
4. **Conditional Logic** - For error handling and routing
5. **Speech Recognition** - For understanding user inputs
6. **Text-to-Speech** - For reading responses to users

---

## Example Full Workflow in Phonely Pseudo-code

```
WORKFLOW: Book Nova Air Flight

START
  SAY: "Welcome to Nova Air. I'll help you book a flight."

  DEPARTURE:
    SAY: "Which city would you like to depart from?"
    LISTEN: departure_input
    CALL /resolve-airport with {input: departure_input}
    IF error:
      SAY: "Sorry, I couldn't find that airport. Please try again."
      GOTO DEPARTURE
    STORE: from_code = response.iata_code
    SAY: response.message

  DESTINATION:
    SAY: "Where would you like to go?"
    LISTEN: destination_input
    CALL /resolve-airport with {input: destination_input}
    IF error:
      SAY: "Sorry, I couldn't find that airport. Please try again."
      GOTO DESTINATION
    STORE: to_code = response.iata_code
    SAY: response.message

  DATE:
    SAY: "When would you like to travel?"
    LISTEN: date_input
    PARSE: date = normalize_date(date_input)

  SEARCH:
    CALL /search-flights with {from: from_code, to: to_code, date: date}
    IF error == "NO_ROUTE_AVAILABLE":
      SAY: "Unfortunately, we don't fly that route. Would you like to try a different destination?"
      GOTO DESTINATION
    IF error == "NO_FLIGHTS_AVAILABLE":
      SAY: "No flights available on that date. Would you like to try another date?"
      GOTO DATE

    flights = response.flights (limit to 3)
    SAY: "I found " + response.flights_found + " flights:"
    FOR EACH flight:
      SAY: "Flight " + flight.flight_number + " at " + flight.departure_time + ", $" + flight.price

    SAY: "Which flight would you prefer?"
    LISTEN: selection (1-3)
    STORE: selected_flight = flights[selection - 1]

  PASSENGER:
    SAY: "What is the passenger's full name?"
    LISTEN: passenger_name

  CONTACT:
    SAY: "Please provide your phone number or email address"
    LISTEN: contact_input

    IF "@" in contact_input:
      STORE: email_address = contact_input
    ELSE:
      FORMAT: phone_number = format_phone(contact_input)  // "+15551234567"
      STORE: phone_number = phone_number

  BOOKING:
    CALL /create-booking with {
      flight_id: selected_flight.flight_id,
      passenger_name: passenger_name,
      phone_number: phone_number OR null,
      email_address: email_address OR null
    }

    IF error == "MISSING_VALID_CONTACT":
      SAY: "I need either a valid phone number or email address. Please try again."
      GOTO CONTACT

    IF error:
      SAY: "Sorry, there was an issue with your booking. " + error.message
      GOTO PASSENGER

    STORE: confirmation_number = response.confirmation_number
    SAY: response.message
    SAY: "Your confirmation number is " + SPELL(confirmation_number)

  NEXT:
    SAY: "Would you like to ask about our policies, speak to support, or book another flight?"
    LISTEN: choice

    IF "policy" in choice:
      SAY: "What would you like to know about our policies?"
      LISTEN: question
      CALL /ask-policy with {question: question}
      SAY: response.message
      GOTO NEXT

    IF "support" in choice or "agent" in choice:
      CALL /request-transfer with {
        reason: choice,
        passenger_name: passenger_name,
        confirmation_number: confirmation_number
      }
      SAY: response.message
      END

    IF "another" in choice or "book" in choice:
      GOTO DEPARTURE

    SAY: "Thank you for choosing Nova Air. Goodbye!"
    END
```

---

## Deployment Notes

### For Production (Beyond Local Testing)

1. **Use HTTPS** - Phonely requires secure connections
2. **Deploy Server** - Use services like:
   - Heroku
   - AWS Lambda
   - Google Cloud Run
   - DigitalOcean
3. **Set Environment Variables**
   - `PORT` - Server port
   - Any API keys for future integrations
4. **Monitor Logs** - Track API errors and issues
5. **Backup Data** - Store booking confirmations
6. **Rate Limiting** - Prevent abuse
7. **Error Tracking** - Use Sentry or similar
