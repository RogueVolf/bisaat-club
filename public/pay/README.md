# The club's UPI QR

Put the club's UPI QR image here as `upi-qr.png` (exactly that name), and commit it. It is served at
`/pay/upi-qr.png` and shown, with a download button, on the pay step of `/book`.

- A UPI QR is not secret: it only says where to pay.
- Online booking stays off until this file exists (and `MONGODB_URI_BOOKINGS` is set). Without it, `/book`
  says online booking isn't open yet and offers WhatsApp instead.
- Use the QR your bank or UPI app gives for receiving payments, as a square PNG of at least 480 x 480 px.
- To pause online booking, delete the file and redeploy.
