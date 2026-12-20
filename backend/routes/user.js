import express from 'express';
import User from '../models/User.js';
import Appointment from '../models/Appointment.js';
import { verifyFirebaseIdToken } from '../services/firebaseAuth.js';
import { toPlain } from '../utils.js';

const userRouter = express.Router();

// Sign in or create an account with a verified Google (Firebase) ID token.
// Existing accounts keep their profile; new accounts get one created here.
userRouter.post('/auth/google', async (req, res) => {
  const { idToken, phoneNumber } = req.body || {};
  if (!idToken) {
    return res.status(400).json({ error: 'Missing Google ID token' });
  }
  try {
    const claims = await verifyFirebaseIdToken(idToken);
    const uid = claims.user_id || claims.sub;
    const email = claims.email || '';
    const phone = String(phoneNumber || claims.phone_number || '').trim();

    const existing = await User.findOne({ id: uid });
    if (existing) {
      if (email) existing.email = email;
      if (!existing.username) {
        existing.username = claims.name || email.split('@')[0] || 'User';
      }
      if (phone) existing.phoneNumber = phone;
      await existing.save();
      return res.status(200).json({
        ...toPlain(existing),
        isNewUser: false,
        needsPhoneNumber: !existing.phoneNumber,
      });
    }

    const saved = await User.create({
      id: uid,
      username: claims.name || email.split('@')[0] || 'User',
      email,
      phoneNumber: phone,
    });
    console.log('User created with Google in MongoDB:', saved.id);
    return res.status(201).json({
      ...toPlain(saved),
      isNewUser: true,
      needsPhoneNumber: !saved.phoneNumber,
    });
  } catch (error) {
    console.error('Google user auth error:', error.message);
    return res.status(401).json({ error: 'Could not verify your Google sign-in.' });
  }
});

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
      color: "#3f6b52",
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
