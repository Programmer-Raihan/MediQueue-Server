require('dotenv').config()
const { MongoClient, ObjectId } = require('mongodb')
const express = require('express')
const app = express()
const port = process.env.PORT || 8000
const cors = require('cors')
app.use(cors())


const client = new MongoClient(process.env.MONGO_URI);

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

    app.get("/featuredTutors", async(req,res)=>{
      const cursor = tutorsCollection.find().limit(6)
      const result = await cursor.toArray()
      res.send(result)
    })

    app.get("/tutors/:tutorsId", async (req, res) => {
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
// Call this only when your application terminates
//  async function disconnectFromMongoDB() {
//   await client.close();
// }






app.get('/', (req, res) => {
  res.send('Server is working properly')
})

app.listen(port, () => {
  console.log(`App listening on port ${port}`)
})

