import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import mongoose from 'mongoose'
import userRouter from './routes/user.js'
import apptRouter from './routes/appointments.js';
import settingsRouter from './routes/settings.js'
import googleRouter from './routes/google.js'
import paymentsRouter from './routes/payments.js'

const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/scheduly'
await mongoose.connect(mongoUri)
mongoose.connection.on("error", (err) => console.error("MongoDB error:", err))
console.log("Connected to MongoDB")

const app = express();
app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

app.use('/users', userRouter);
app.use('/appointments', apptRouter);
app.use('/settings', settingsRouter);
app.use('/google', googleRouter);
app.use('/payments', paymentsRouter);

app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err)
  res.status(500).json({ error: 'Internal server error' })
})

const PORT = process.env.PORT || 3000
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
