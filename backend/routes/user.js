import express from 'express';
import User from '../models/User.js';
import Appointment from '../models/Appointment.js';
import { toPlain } from '../utils.js';

const userRouter = express.Router();

userRouter.post('/', async (req, res) => {
  const { username, email, id, phoneNumber } = req.body;
  if (!username || !email || !id || !phoneNumber) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  try {
    const newUser = { username, email, id, phoneNumber };
    const saved = await User.findOneAndUpdate({ id }, newUser, {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    });
    console.log('User created in MongoDB:', saved.id);
    await Appointment.create({
      userId: id,
      id: "1",
      title: "example appointment",
      date: new Date().toISOString().split('T')[0], // YYYY-MM-DD
      time: "09:00",
      duration: 60,
      client: "example client name",
      email: "example@email.com",
      type: "video",
      googleSynced: true,
      color: "#4f46e5",
      notes: "Review Q3 OKRs and roadmap planning",
    });
    res.status(201).json(toPlain(saved));
  } catch (error) {
    console.error('Error creating user in MongoDB:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

userRouter.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const user = await User.findOne({ id });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    console.log('User fetched from MongoDB:', id);
    res.status(200).json(toPlain(user));
  } catch (error) {
    console.error('Error fetching user from MongoDB:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default userRouter;
