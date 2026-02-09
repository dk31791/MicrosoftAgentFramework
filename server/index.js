import express from 'express';
import cors from 'cors';

const app = express();
const port = process.env.PORT || 4000;

const eventStore = [];

app.use(cors());
app.use(express.json());

app.get('/api/proctoring/events', (req, res) => {
  res.json({ count: eventStore.length, events: eventStore.slice(-50) });
});

app.post('/api/proctoring/events', (req, res) => {
  const event = {
    id: crypto.randomUUID(),
    receivedAt: new Date().toISOString(),
    ...req.body
  };
  eventStore.push(event);
  res.status(201).json({ status: 'ok', event });
});

app.listen(port, () => {
  console.log(`Proctoring server listening on port ${port}`);
});
