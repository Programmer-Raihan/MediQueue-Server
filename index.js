
const { createRemoteJWKSet, jwtVerify } = require('jose-cjs');
require('dotenv').config();

const { MongoClient, ObjectId } = require('mongodb');
const express = require('express');
const cors = require('cors');

const app = express();
const port = process.env.PORT || 8000;

app.use(cors());
app.use(express.json());

const JWKS = createRemoteJWKSet(
  new URL(`${process.env.BETTER_AUTH_URL}/api/auth/jwks`)
);

const client = new MongoClient(process.env.MONGO_URI);

let dbPromise;

// MongoDB connection helper
async function getCollections() {
  if (!dbPromise) {
    dbPromise = client.connect()
      .then(() => {
        console.log("Successfully connected to MongoDB!");

        const db = client.db("mediqueue_db");

        return {
          tutorsCollection: db.collection("tutors"),
          bookingsCollection: db.collection("bookings")
        };
      })
      .catch((error) => {
        dbPromise = null;
        console.error("MongoDB connection failed:", error);
        throw error;
      });
  }

  return dbPromise;
}

// JWT verification
const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const { payload } = await jwtVerify(token, JWKS);
    req.user = payload;
    next();
  } catch (error) {
    console.error("Token validation failed:", error);

    return res.status(401).json({
      message: "Invalid token"
    });
  }
};

// Root route
app.get('/', (req, res) => {
  res.send("Server is working properly");
});

// User's tutors
app.get("/my-tutors", verifyToken, async (req, res) => {
  try {
    const { tutorsCollection } = await getCollections();
    const email = req.user?.email;

    if (!email) {
      return res.status(401).json({
        message: "User email not found."
      });
    }

    const result = await tutorsCollection
      .find({ createdByEmail: email })
      .sort({ createdAt: -1 })
      .toArray();

    res.send(result);
  } catch (error) {
    console.error("Error fetching my tutors:", error);
    res.status(500).json({
      message: "Failed to fetch your tutors."
    });
  }
});

// Add tutor
app.post("/tutors", verifyToken, async (req, res) => {
  try {
    const { tutorsCollection } = await getCollections();

    const {
      createdAt,
      createdByEmail,
      _id,
      ...tutorData
    } = req.body;

    if (!req.user?.email) {
      return res.status(401).json({
        message: "User email not found."
      });
    }

    const newTutor = {
      ...tutorData,
      createdAt: new Date(),
      createdByEmail: req.user.email
    };

    const result = await tutorsCollection.insertOne(newTutor);

    res.status(201).json({
      message: "Tutor added successfully.",
      insertedId: result.insertedId
    });
  } catch (error) {
    console.error("Error adding tutor:", error);
    res.status(500).json({
      message: "Failed to add tutor."
    });
  }
});

// Update tutor profile
app.patch("/tutors/:id", verifyToken, async (req, res) => {
  try {
    const { tutorsCollection } = await getCollections();
    const { id } = req.params;
    const email = req.user?.email;

    if (!email) {
      return res.status(401).json({
        message: "User email not found."
      });
    }

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid tutor ID."
      });
    }

    const {
      _id,
      createdAt,
      createdByEmail,
      ...updateData
    } = req.body;

    const result = await tutorsCollection.updateOne(
      {
        _id: new ObjectId(id),
        createdByEmail: email
      },
      {
        $set: updateData
      }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        message: "Tutor not found or unauthorized."
      });
    }

    res.json({
      message: "Tutor updated successfully."
    });
  } catch (error) {
    console.error("Error updating tutor:", error);
    res.status(500).json({
      message: "Failed to update tutor."
    });
  }
});

// Delete tutor profile
app.delete("/tutors/:id", verifyToken, async (req, res) => {
  try {
    const { tutorsCollection } = await getCollections();
    const { id } = req.params;
    const email = req.user?.email;

    if (!email) {
      return res.status(401).json({
        message: "User email not found."
      });
    }

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid tutor ID."
      });
    }

    const result = await tutorsCollection.deleteOne({
      _id: new ObjectId(id),
      createdByEmail: email
    });

    if (result.deletedCount === 0) {
      return res.status(404).json({
        message: "Tutor not found or unauthorized."
      });
    }

    res.json({
      message: "Tutor deleted successfully."
    });
  } catch (error) {
    console.error("Error deleting tutor:", error);
    res.status(500).json({
      message: "Failed to delete tutor."
    });
  }
});

// Add booking
app.post("/bookings", verifyToken, async (req, res) => {
  try {
    const { tutorsCollection, bookingsCollection } =
      await getCollections();

    const {
      tutorId,
      studentName,
      studentEmail,
      phone
    } = req.body;

    if (!tutorId || !studentName || !studentEmail || !phone) {
      return res.status(400).json({
        message: "All booking fields are required."
      });
    }

    if (!ObjectId.isValid(tutorId)) {
      return res.status(400).json({
        message: "Invalid tutor ID."
      });
    }

    const tutor = await tutorsCollection.findOne({
      _id: new ObjectId(tutorId)
    });

    if (!tutor) {
      return res.status(404).json({
        message: "Tutor not found."
      });
    }

    const currentSlots = Number(tutor.totalSlot ?? 0);

    if (currentSlots <= 0) {
      return res.status(400).json({
        message: "No available slots left."
      });
    }

    if (tutor.sessionStartDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const startDate = new Date(tutor.sessionStartDate);
      startDate.setHours(0, 0, 0, 0);

      if (!Number.isNaN(startDate.getTime()) && today < startDate) {
        return res.status(400).json({
          message: "Booking is not available yet for this tutor"
        });
      }
    }

    const normalizedEmail = studentEmail.trim().toLowerCase();

    const existingBooking = await bookingsCollection.findOne({
      tutorId,
      studentEmail: normalizedEmail,
      status: { $ne: "cancelled" }
    });

    if (existingBooking) {
      return res.status(409).json({
        message: "You have already booked this session."
      });
    }

    const updatedTutorResult = await tutorsCollection.findOneAndUpdate(
      {
        _id: new ObjectId(tutorId),
        totalSlot: { $gt: 0 }
      },
      {
        $inc: { totalSlot: -1 }
      },
      {
        returnDocument: "after"
      }
    );

    const updatedTutor =
      updatedTutorResult?.value ?? updatedTutorResult;

    if (!updatedTutor) {
      return res.status(400).json({
        message: "No available slots left."
      });
    }

    const bookingDoc = {
      tutorId,
      tutorName: tutor.tutorName,
      studentName: studentName.trim(),
      studentEmail: normalizedEmail,
      phone: phone.trim(),
      status: "booked",
      createdAt: new Date().toISOString()
    };

    const bookingResult = await bookingsCollection.insertOne(bookingDoc);

    return res.status(201).json({
      message: "Session booked successfully!",
      bookingId: bookingResult.insertedId,
      booking: {
        ...bookingDoc,
        _id: bookingResult.insertedId
      },
      updatedSlot: updatedTutor.totalSlot
    });
  } catch (error) {
    console.error("Booking error:", error);
    return res.status(500).json({
      message: "Failed to book session."
    });
  }
});

// Get bookings
app.get("/bookings", verifyToken, async (req, res) => {
  try {
    const { bookingsCollection } = await getCollections();
    const email = req.query.email?.trim().toLowerCase();

    if (!email) {
      return res.status(400).json({
        message: "Email query is required."
      });
    }

    if (
      req.user?.email &&
      req.user.email.toLowerCase() !== email
    ) {
      return res.status(403).json({
        message: "Forbidden access."
      });
    }

    const result = await bookingsCollection
      .find({ studentEmail: email })
      .sort({ createdAt: -1 })
      .toArray();

    res.send(result);
  } catch (error) {
    console.error("Error fetching bookings:", error);
    res.status(500).json({
      message: "Failed to fetch booked sessions."
    });
  }
});

// Cancel booking
app.patch("/bookings/:id", verifyToken, async (req, res) => {
  try {
    const { tutorsCollection, bookingsCollection } =
      await getCollections();

    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid booking ID."
      });
    }

    const bookingQuery = {
      _id: new ObjectId(id)
    };

    const booking = await bookingsCollection.findOne(bookingQuery);

    if (!booking) {
      return res.status(404).json({
        message: "Booking not found."
      });
    }

    if (
      req.user?.email &&
      booking.studentEmail !== req.user.email.toLowerCase()
    ) {
      return res.status(403).json({
        message: "Forbidden access."
      });
    }

    if (booking.status === "cancelled") {
      return res.status(400).json({
        message: "This session is already cancelled."
      });
    }

    await bookingsCollection.updateOne(bookingQuery, {
      $set: { status: "cancelled" }
    });

    if (booking.tutorId && ObjectId.isValid(booking.tutorId)) {
      await tutorsCollection.updateOne(
        {
          _id: new ObjectId(booking.tutorId)
        },
        {
          $inc: { totalSlot: 1 }
        }
      );
    }

    res.json({
      message: "Session cancelled successfully."
    });
  } catch (error) {
    console.error("Cancel booking error:", error);
    res.status(500).json({
      message: "Failed to cancel session."
    });
  }
});

// Get tutors with filtering
app.get("/tutors", async (req, res) => {
  try {
    const { tutorsCollection } = await getCollections();
    const { search, startDate, endDate } = req.query;

    const filter = {};

    if (search) {
      filter.tutorName = {
        $regex: search,
        $options: "i"
      };
    }

    if (startDate || endDate) {
      filter.createdAt = {};

      if (startDate) {
        filter.createdAt.$gte =
          new Date(`${startDate}T00:00:00.000Z`);
      }

      if (endDate) {
        filter.createdAt.$lte =
          new Date(`${endDate}T23:59:59.999Z`);
      }
    }

    const result = await tutorsCollection.find(filter).toArray();

    res.send(result);
  } catch (error) {
    console.error("Error fetching tutors:", error);
    res.status(500).json({
      message: "Failed to fetch tutors."
    });
  }
});

// Featured tutors
app.get("/featuredTutors", async (req, res) => {
  try {
    const { tutorsCollection } = await getCollections();

    const result = await tutorsCollection
      .aggregate([{ $limit: 6 }])
      .toArray();

    res.send(result);
  } catch (error) {
    console.error("Error fetching featured tutors:", error);
    res.status(500).json({
      message: "Failed to fetch featured tutors."
    });
  }
});

// Single tutor details
app.get("/tutors/:tutorsId", verifyToken, async (req, res) => {
  try {
    const { tutorsCollection } = await getCollections();
    const { tutorsId } = req.params;

    if (!ObjectId.isValid(tutorsId)) {
      return res.status(400).json({
        message: "Invalid tutor ID."
      });
    }

    const result = await tutorsCollection.findOne({
      _id: new ObjectId(tutorsId)
    });

    if (!result) {
      return res.status(404).json({
        message: "Tutor not found."
      });
    }

    res.json(result);
  } catch (error) {
    console.error("Error fetching tutor:", error);
    res.status(500).json({
      message: "Failed to fetch tutor."
    });
  }
});

// Local development only
if (process.env.NODE_ENV !== "production") {
  app.listen(port, () => {
    console.log(`App listening on port ${port}`);
  });
}

// Export Express app for Vercel
module.exports = app;
