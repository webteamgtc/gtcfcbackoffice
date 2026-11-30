// Who the portal belongs to: GTCFX Securities Brokers L.L.C.
export const BRAND = {
  name: 'GTCFX Securities Brokers',
  legalName: 'GTCFX Securities Brokers L.L.C',
  // the search / social preview of the portal (src/app/layout.js); each page adds its own title and description
  title: 'Client Application Portal',
  description:
    'Apply online with GTCFX Securities Brokers L.L.C. Share your details, verify your identity securely and track the progress of your application in one place.',
  // set the client support address here once it is confirmed; the portal hides the e-mail link while it is empty
  supportEmail: '',
  // the documents the client signs in the application's agreement step (src/app/apply). With a `url` (a PDF: a full
  // https link, or a file in public/ such as '/docs/client-agreement.pdf'), the card gets a Read button that opens it.
  // `declaration`: the text of its checkbox (default AGREEMENT_TEXT in src/lib/application.js)
  agreements: [
    {
      title: 'Client Agreement - CAT5',
      url: '/client-agreement.pdf', // public/client-agreement.pdf
      declaration:
        'I confirm that I have carefully read all the Client Agreement - CAT5, and understand that GTCFX Securities Brokers L.L.C acts solely as an introducing entity, facilitating my introduction to the relevant Service Provider, and is not the provider of the financial products or services offered. I understand that my contractual relationship for such products and services will be directly with the Service Provider. I agree to sign this legally binding contract and accept the associated responsibilities. I understand and agree that this electronic signature is equivalent to a handwritten signature.'
    },
    { title: 'Risk Acknowledgement and Disclosure', url: '' }
  ],
  // signed by corporate clients in their last step (2.8)
  corporateAgreement: { title: 'Client Agreement (Corporate)', url: '' },
  // the "I have read, understood and agree to be bound by the terms of the following documents" declaration (declarations
  // step) links to this page of the website, which lists all the legal documents; it opens in a new tab
  legalDocumentsUrl: 'https://www.gtcfx.com/en-ae/legal-documents'
};
