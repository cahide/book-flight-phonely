Nova Air Mock API Project

Files:
- city_airports_100.csv: 100 city/airport/IATA records.
- flights_mock.csv: larger mock flight database for testing.
- flights_mock.json: same flight data in JSON format, used by server.js.
- server.js: Express API with endpoints for Phonely tools.
- package.json: Node project configuration.
- nova_air_policy_knowledge_base.txt: policy text for Phonely Knowledge Base.

Run locally:
1. npm install
2. npm start
3. Test http://localhost:3000/health

Endpoints:
POST /resolve-airport { "input": "Los Angeles" }
POST /search-flights { "from": "LAX", "to": "JFK", "date": "2026-06-15" }
POST /create-booking { "flight_id": "NV102", "passenger_name": "Cahide Tuncer", "contact": "cahide@example.com" }
POST /send-confirmation { "confirmation_number": "NV123ABC" }

Special no-flight test:
POST /search-flights { "from": "AAL", "to": "YVR", "date": "2026-06-15" } returns 404.
