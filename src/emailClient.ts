import imapSimple from 'imap-simple';
import { simpleParser } from 'mailparser';

export interface Email {
  id: string;
  sender: string;
  subject: string;
  date: string;
  body: string;
}

// Function to get the IMAP config dynamically from env variables
function getImapConfig() {
  const user = process.env.EMAIL_ADDRESS;
  const password = process.env.APP_PASSWORD;

  if (!user || !password) {
    throw new Error("Missing EMAIL_ADDRESS or APP_PASSWORD in .env file");
  }

  return {
    imap: {
      user,
      password,
      host: 'imap.gmail.com', // Default to Gmail, change if using another provider
      port: 993,
      tls: true,
      authTimeout: 10000, // Increased timeout to 10 seconds
      tlsOptions: { rejectUnauthorized: false }
    }
  };
}

export async function getRecentEmails(limit: number = 10): Promise<Omit<Email, 'body'>[]> {
  console.error("Starting getRecentEmails...");
  console.error("Connecting to IMAP...");
  const connection = await imapSimple.connect(getImapConfig());
  console.error("Connected! Opening INBOX...");
  const box = await connection.openBox('INBOX');
  const totalMessages = (box as any).messages.total;
  console.error("INBOX opened. Total messages:", totalMessages);

  // Instead of fetching the headers for EVERY email (which causes timeouts if you have thousands),
  // we will only fetch the headers for the last `limit` messages.
  const start = Math.max(1, totalMessages - limit + 1);
  const searchCriteria = [`${start}:*`]; 

  const fetchOptions = {
    bodies: ['HEADER'],
    struct: true,
  };

  console.error(`Searching sequence ${searchCriteria[0]}...`);
  const messages = await connection.search(searchCriteria, fetchOptions);
  console.error(`Found ${messages.length} messages! Parsing...`);

  // Take the last N messages
  const recentMessages = messages.slice(-limit).reverse(); 

  const emails = recentMessages.map((msg) => {
    const headerPart = msg.parts.find((part) => part.which === 'HEADER');
    const subject = headerPart?.body?.subject?.[0] || 'No Subject';
    const sender = headerPart?.body?.from?.[0] || 'Unknown Sender';
    
    return {
      id: msg.attributes.uid.toString(),
      sender,
      subject,
      date: msg.attributes.date.toISOString(),
    };
  });

  connection.end();
  return emails;
}

export async function getEmailContent(id: string): Promise<string> {
  const connection = await imapSimple.connect(getImapConfig());
  await connection.openBox('INBOX');

  const searchCriteria = [['UID', id]];
  const fetchOptions = {
    bodies: [''], // Fetch the entire body
    struct: true,
  };

  const messages = await connection.search(searchCriteria, fetchOptions);
  
  if (messages.length === 0) {
    connection.end();
    throw new Error(`Email with id ${id} not found.`);
  }

  const msg = messages[0];
  const allPart = msg.parts.find((part) => part.which === '');
  
  if (!allPart || !allPart.body) {
    connection.end();
    throw new Error(`Could not read body for email ${id}.`);
  }

  // Use mailparser to parse the raw email source
  const parsed = await simpleParser(allPart.body);
  connection.end();

  return parsed.text || "No text body available.";
}

// Internal summarization would still just use the content and an LLM
export async function summarizeEmailInternally(id: string): Promise<string> {
  const content = await getEmailContent(id);
  
  // Here we would call an LLM API to summarize the content
  return `[Mock Internal Summary] This email is ${content.length} characters long. To really summarize this server-side, you'd need an OpenAI/Anthropic API key here!`;
}
