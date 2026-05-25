import express from "express";
import fs from "fs";
import crypto from "crypto";

const app = express();
app.use(express.json());
app.use((req, res, next) => {
  console.log(
    "REQUEST BODY:",
    req.method,
    req.path,
    JSON.stringify(req.body, null, 2),
  );
  next();
});

const PORT = process.env.PORT || 3000;
const airports = readCsv("./city_airports_100.csv");
const flights = JSON.parse(fs.readFileSync("./flights_mock.json", "utf-8"));
const knowledgeBase = fs.readFileSync(
  "./nova_air_policy_knowledge_base.txt",
  "utf-8",
);
const bookings = [];

function readCsv(path) {
  const text = fs.readFileSync(path, "utf-8").trim();
  const [headerLine, ...lines] = text.split("\n");
  const headers = headerLine.split(",");
  return lines.map((line) => {
    const values = line.split(",");
    return Object.fromEntries(headers.map((h, i) => [h, values[i]]));
  });
}

function normalize(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function isValidTravelDate(dateString) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const travelDate = new Date(dateString);
  if (Number.isNaN(travelDate.getTime())) return false;
  travelDate.setHours(0, 0, 0, 0);
  const oneYearFromToday = new Date(today);
  oneYearFromToday.setFullYear(today.getFullYear() + 1);
  return travelDate >= today && travelDate <= oneYearFromToday;
}
function cleanInput(value) {
  return String(value || "")
    .trim()
    .replace(/^\{+/, "")
    .replace(/\}+$/, "")
    .replace(/^"+|"+$/g, "")
    .replace(/^'+|'+$/g, "")
    .trim();
}

function getAirportCode(airport) {
  if (!airport) return null;

  return cleanInput(
    airport.iata_code ||
      airport.iata ||
      airport.IATA ||
      airport.code ||
      airport.Code ||
      airport.airport_code ||
      airport["IATA Code"] ||
      airport["iata_code\r"] ||
      null,
  );
}

function resolveAirport(input) {
  const normalized = cleanInput(input).toLowerCase();

  return airports.find((a) => {
    const cityName = String(
      a.city_name || a.city || a.City || a.cityName || a["City Name"] || "",
    )
      .toLowerCase()
      .trim();

    const airportName = String(
      a.airport_name ||
        a.airport ||
        a.Airport ||
        a.airportName ||
        a["Airport Name"] ||
        "",
    )
      .toLowerCase()
      .trim();

    const iataCode = String(getAirportCode(a) || "")
      .toLowerCase()
      .trim();

    return (
      cityName === normalized ||
      airportName === normalized ||
      iataCode === normalized
    );
  });
}

function normalizeDateInput(value) {
  let raw = String(value || "").trim();

  // Remove backslashes and extra quotes from Phonely input
  raw = raw
    .replace(/\\/g, "")
    .replace(/^"+|"+$/g, "")
    .replace(/^'+|'+$/g, "")
    .trim();

  raw = raw
    .replace(/^"+|"+$/g, "")
    .replace(/^'+|'+$/g, "")
    .trim();

  // Already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw;
  }

  // DD/MM/YYYY, for example 15/06/2026
  const slashMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]);
    const year = slashMatch[3];

    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  // Natural date fallback, for example June 15 2026
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    const year = parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, "0");
    const day = String(parsed.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  return "";
}
app.post("/resolve-airport", (req, res) => {
  const input = cleanInput(req.body.input);
  const airport = resolveAirport(input);

  if (!airport) {
    return res.status(404).json({
      error: "UNKNOWN_AIRPORT",
      message: `I could not find the airport for "${input}". Please try: a city name (like "Los Angeles"), an airport name (like "JFK"), or an IATA code (like "LAX").`,
      input,
    });
  }

  const iataCode = getAirportCode(airport);
  const cityName = airport.city_name || airport.city || airport.City;
  const airportName =
    airport.airport_name || airport.airport || airport.Airport;

  res.json({
    input,
    city_name: cityName,
    airport_name: airportName,
    iata_code: iataCode,
    message: `I found ${airportName} in ${cityName} with code ${iataCode}.`,
  });
});

app.post("/search-flights", (req, res) => {
  let { from, to, date } = req.body;
  date = normalizeDateInput(date);
  const fromAirport = resolveAirport(from);
  const toAirport = resolveAirport(to);
  const fromCode = getAirportCode(fromAirport);
  const toCode = getAirportCode(toAirport);

  from = fromCode
    ? String(fromCode).trim().toUpperCase()
    : String(from || "")
        .trim()
        .toUpperCase();
  to = toCode
    ? String(toCode).trim().toUpperCase()
    : String(to || "")
        .trim()
        .toUpperCase();

  console.log("RESOLVED SEARCH INPUT:", { from, to, date });

  // Validate that both airports exist in our system
  if (!fromAirport && !fromCode) {
    return res.status(404).json({
      error: "UNKNOWN_DEPARTURE_AIRPORT",
      message: `I could not find the departure airport: ${req.body.from}. Please try another city or airport code.`,
    });
  }

  if (!toAirport && !toCode) {
    return res.status(404).json({
      error: "UNKNOWN_DESTINATION_AIRPORT",
      message: `I could not find the destination airport: ${req.body.to}. Please try another city or airport code.`,
    });
  }

  if (!from || !to || !date) {
    return res.status(400).json({
      error: "MISSING_REQUIRED_FIELDS",
      message: "Departure, destination, and travel date are required.",
    });
  }

  if (!isValidTravelDate(date)) {
    return res.status(400).json({
      error: "INVALID_DATE",
      message: "Travel date must be today or within one year from today.",
    });
  }

  console.log("FIRST FLIGHT SAMPLE:", flights[0]);
  console.log("SEARCHING FOR:", { from, to, date });

  const matches = flights.filter(
    (f) =>
      f.from_iata === from &&
      f.to_iata === to &&
      f.travel_date === date &&
      Number(f.seats_available) > 0,
  );

  // Check if the route exists at all (regardless of date)
  const routeExists = flights.some(
    (f) => f.from_iata === from && f.to_iata === to,
  );

  if (matches.length === 0) {
    if (!routeExists) {
      return res.status(404).json({
        error: "NO_ROUTE_AVAILABLE",
        message: `Nova Air does not currently operate flights from ${from} to ${to}. Please try a different route.`,
      });
    } else {
      return res.status(404).json({
        error: "NO_FLIGHTS_AVAILABLE",
        message: `No flights are available from ${from} to ${to} on ${date}. Please try a different date.`,
      });
    }
  }

  res.json({
    from_iata: from,
    to_iata: to,
    travel_date: date,
    flights_found: matches.length,
    flights: matches.slice(0, 5),
  });
});

app.post("/create-booking", (req, res) => {
  let { flight_id, passenger_name, phone_number, email_address, contact } =
    req.body;

  flight_id = cleanInput(flight_id).toUpperCase();
  passenger_name = cleanInput(passenger_name);
  phone_number = cleanInput(phone_number || "");
  email_address = cleanInput(email_address || "");
  contact = cleanInput(contact || "");

  // Backward compatibility: if old contact field is still used
  if (!phone_number && contact && contact.includes("@")) {
    email_address = contact;
  } else if (!phone_number && contact) {
    phone_number = contact;
  }

  if (!flight_id || !passenger_name) {
    return res.status(400).json({
      error: "MISSING_PASSENGER_DETAILS",
      message: "Flight selection and passenger name are required.",
    });
  }

  const isUSPhone = /^\+1\d{10}$/.test(phone_number);
  const hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email_address);

  if (!isUSPhone && !hasEmail) {
    return res.status(400).json({
      error: "MISSING_VALID_CONTACT",
      message:
        "A valid US phone number starting with +1 or a valid email address is required.",
    });
  }

  const flight = flights.find(
    (f) =>
      String(f.flight_id || "").toUpperCase() === flight_id ||
      String(f.flight_number || "").toUpperCase() === flight_id,
  );

  if (!flight) {
    return res.status(404).json({
      error: "FLIGHT_NOT_FOUND",
      message:
        "The selected flight was not found. Please verify the flight number and try again.",
    });
  }

  // Check if flight still has available seats
  if (Number(flight.seats_available) <= 0) {
    return res.status(400).json({
      error: "NO_SEATS_AVAILABLE",
      message:
        "Unfortunately, there are no more seats available on this flight.",
    });
  }

  const confirmation_number =
    "NV" + crypto.randomBytes(3).toString("hex").toUpperCase();

  const delivery_method = isUSPhone ? "SMS" : "EMAIL";
  const delivery_contact = isUSPhone ? phone_number : email_address;

  const booking = {
    status: "CONFIRMED",
    confirmation_status: "SENT",
    delivery_method,
    delivery_contact,
    confirmation_number,
    passenger_name,
    phone_number,
    email_address,
    flight,
    booking_summary: `Your booking with Nova Air is confirmed. Your confirmation number is ${confirmation_number}. You are booked on Nova Air flight ${flight.flight_number} from ${flight.from_iata} to ${flight.to_iata} on ${flight.travel_date}, departing at ${flight.departure_time} and arriving at ${flight.arrival_time}. I've sent the confirmation by ${delivery_method === "SMS" ? "text message" : "email"}.`,
    message: `Perfect! Your booking is confirmed, ${passenger_name}. Your confirmation number is ${confirmation_number}. You'll receive a ${delivery_method === "SMS" ? "text" : "email"} confirmation shortly.`,
  };

  bookings.push(booking);

  res.json(booking);
});
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    service: "Nova Air mock API",
  });
});

app.listen(PORT, () => {
  console.log(`Nova Air mock API running on http://localhost:${PORT}`);
});

/*app.post("/send-confirmation", (req, res) => {
  const confirmation_number = cleanInput(
    req.body.confirmation_number,
  ).toUpperCase();

  const booking = bookings.find(
    (b) =>
      String(b.confirmation_number || "").toUpperCase() === confirmation_number,
  );

  if (!booking) {
    return res.status(404).json({
      error: "BOOKING_NOT_FOUND",
      message: "Booking was not found. Please verify your confirmation number.",
    });
  }

  const isUSPhone = /^\+1\d{10}$/.test(booking.phone_number);
  const hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(booking.email_address);

  if (!isUSPhone && !hasEmail) {
    return res.status(400).json({
      error: "MISSING_VALID_CONTACT",
      message:
        "A valid US phone number or email address is required to send confirmation.",
    });
  }

  const delivery_method = isUSPhone ? "SMS" : "EMAIL";
  const delivery_contact = isUSPhone
    ? booking.phone_number
    : booking.email_address;

  res.json({
    status: "SENT",
    delivery_method,
    delivery_contact,
    confirmation_number: booking.confirmation_number,
    flight_number: booking.flight.flight_number,
    message: `Confirmation sent! Your Nova Air flight ${booking.flight.flight_number} from ${booking.flight.from_iata} to ${booking.flight.to_iata} details have been sent by ${delivery_method}.`,
    booking_summary: `Your Nova Air confirmation has been sent by ${delivery_method === "SMS" ? "text message" : "email"}. Your confirmation number is ${booking.confirmation_number}.`,
  });
});*/
