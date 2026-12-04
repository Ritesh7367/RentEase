
import dotenv from "dotenv";
import connectDB from "./db/db.js";
import { server } from "./app.js";
import { validateEnv } from "./utils/validateEnv.js";
dotenv.config();
validateEnv();

connectDB()
.then(()=>{
    server.listen(process.env.PORT || 8000,()=>{
        console.log(`server is starting on on port ${process.env.PORT}`)
    })
})
.catch((err)=>{
    console.log("MONGODB connection failed",err
    )
})
