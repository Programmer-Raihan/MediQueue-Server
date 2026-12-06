const { createRemoteJWKSet, jwtVerify } = require('jose-cjs');
require('dotenv').config()
const { MongoClient, ObjectId } = require('mongodb')
const express = require('express')
const app = express()

const JWKS = createRemoteJWKSet(
  new URL(`${process.env.BETTER_AUTH_URL}/api/auth/jwks`)
);
const port = process.env.PORT || 8000
const cors = require('cors')
app.use(cors())



const client = new MongoClient(process.env.MONGO_URI);
const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  try {
    const { payload } = await jwtVerify(token, JWKS);

    req.user = payload;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid token' });
  }
};

async function connectToMongoDB() {
  try {
    await client.connect();
    console.log("You successfully connected to MongoDB!");
    // all codes
    const db = client.db("mediqueue_db")
    const tutorsCollection = db.collection("tutors");

    app.get("/tutors", async (req, res) => {
      const cursor = tutorsCollection.find();
      const result = await cursor.toArray()

      res.send(result)
      // console.log(result)

    })

    app.get("/featuredTutors", async (req, res) => {
      const result = await tutorsCollection.aggregate([
        { $limit: 6 }
      ]).toArray();

      res.send(result);
    });

    app.get("/tutors/:tutorsId", verifyToken,async (req, res) => {
      const { tutorsId } = req.params;
      // console.log(tutorsId)
      const query = { _id: new ObjectId(tutorsId) }
      const result = await tutorsCollection.findOne(query)
      res.send(result)
    })



    return client;
  } catch (err) {
    console.dir(err);
  }
}

connectToMongoDB()


app.get('/', (req, res) => {
  res.send('Server is working properly')
})

app.listen(port, () => {
  console.log(`App listening on port ${port}`)
})
