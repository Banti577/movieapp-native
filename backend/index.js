require('dotenv').config();

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const twilioSDK = require('twilio');

const app = express();

const AccessToken = twilioSDK.jwt.AccessToken;
const VoiceGrant = AccessToken.VoiceGrant;

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const apiKey = process.env.TWILIO_API_KEY;
const apiSecret = process.env.TWILIO_API_SECRET;
const twimlAppSid = process.env.TWIML_APP_SID;
const pushCredentialSid = process.env.TWILIO_PUSH_CREDENTIAL_SID?.trim();

const PORT = process.env.PORT || 3000;

const allowedOrigins = [
    'http://localhost:5173',
    'https://bake-nova.vercel.app',
];

app.use(cors({
    origin: allowedOrigins,
    credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static('public'));
app.use('/public', express.static('public'));

app.get('/voice/token', (req, res) => {
    const identity = req.query.identity?.trim();

    if (!identity) {
        return res.status(400).send({
            error: 'identity is required',
        });
    }

    const missingConfig = [
        ['TWILIO_ACCOUNT_SID', accountSid],
        ['TWILIO_API_KEY', apiKey],
        ['TWILIO_API_SECRET', apiSecret],
        ['TWIML_APP_SID', twimlAppSid],
    ]
        .filter(([, value]) => !value)
        .map(([key]) => key);

    if (missingConfig.length > 0) {
        return res.status(500).send({
            error: `Missing Twilio config: ${missingConfig.join(', ')}`,
        });
    }

    console.log('Creating voice token for identity:', identity);

    const token = new AccessToken(
        accountSid,
        apiKey,
        apiSecret,
        {
            identity,
        }
    );

    const voiceGrantOptions = {
        outgoingApplicationSid: twimlAppSid,
        incomingAllow: true,
    };

    const hasPushCredential =
        Boolean(pushCredentialSid && !pushCredentialSid.includes('xxxx'));

    if (hasPushCredential) {
        voiceGrantOptions.pushCredentialSid = pushCredentialSid;
    }

    const voiceGrant = new VoiceGrant(voiceGrantOptions);

    token.addGrant(voiceGrant);

    return res.send({
        token: token.toJwt(),
        hasPushCredential,
    });
});

app.post('/voice', (req, res) => {
    const to = req.body.To || req.query.To;
    const twiml = new twilioSDK.twiml.VoiceResponse();

    if (!to) {
        twiml.say('No destination was provided.');
    } else if (/^\+?[1-9]\d{7,14}$/.test(to)) {
        twiml.dial(to);
    } else {
        const dial = twiml.dial();
        dial.client(to);
    }

    res.type('text/xml');
    return res.send(twiml.toString());
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
