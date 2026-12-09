# MediQueue – Server Side

MediQueue is a tutor booking platform that connects students with tutors. This repository contains the backend REST API, built with Node.js, Express.js, and MongoDB.

## Features

- **Tutor Management:** Create, view, update, and delete tutor profiles.
- **Tutor Discovery:** Browse tutors and explore featured tutors.
- **Booking Management:** Create, view, and cancel tutoring session bookings.
- **Authentication:** Secure protected API routes using JWT verification.
- **Authorization:** Restrict access to protected resources based on authenticated users.
- **Database Integration:** Store tutor and booking information using MongoDB.

## Technologies Used

- Node.js
- Express.js
- MongoDB
- MongoDB Node.js Driver
- JSON Web Token (JWT)
- JOSE
- CORS
- dotenv
- Vercel

## API Endpoints

### Tutor Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/tutors` | Get all tutors |
| GET | `/tutors/:tutorsId` | Get tutor details |
| GET | `/featuredTutors` | Get featured tutors |
| GET | `/my-tutors` | Get tutors created by the authenticated user |
| POST | `/tutors` | Create a tutor profile |
| PATCH | `/tutors/:id` | Update a tutor profile |
| DELETE | `/tutors/:id` | Delete a tutor profile |

### Booking Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/bookings` | Create a booking |
| GET | `/bookings` | Get bookings |
| PATCH | `/bookings/:id` | Update or cancel a booking |


**Live API:** `https://mediqueue-client-side-ashy.vercel.app`


