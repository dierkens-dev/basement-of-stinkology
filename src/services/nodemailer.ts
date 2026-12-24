import mailer from "nodemailer";

export const transport = mailer.createTransport({
  host: "in.mailjet.com",
  port: 2525,
  requireTLS: true,
  tls: {
    minVersion: "TLSv1.2",
  },
  auth: {
    user: process.env.BOS_MAILJET_API_KEY,
    pass: process.env.BOS_MAILJET_API_SECRET,
  },
});
