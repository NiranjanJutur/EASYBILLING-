/**
 * TallyIntegrationService.ts
 * ──────────────────────────
 * Handles export of transactions to Tally-compatible XML format.
 * and provides placeholders for E-Invoice / E-Way Bill (Permit) integration.
 */

import { isSale, Transaction } from '../../models/Transaction';

const xmlText = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Generates a Tally-compliant XML for a batch of transactions.
 * Uses the simplified "Sales Voucher" format for TallyPrime / Tally.ERP 9.
 */
export const generateTallyXML = (transactions: Transaction[], storeName: string): string => {

  let xml = `<?xml version="1.0"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>All Masters</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${xmlText(storeName)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
`;

  transactions.filter(isSale).forEach(t => {
    const date = t.timestamp.split('T')[0].replace(/-/g, '');
    const partyName = xmlText(t.customerName || 'Cash');
    const billNo = xmlText(t.billNo);
    const lineTotal = t.items.reduce((sum, item) => sum + item.total, 0);
    const gstPaise = Math.round(t.totalGST * 100);
    const taxablePaise = Math.round(lineTotal * 100) - gstPaise;
    const roundingPaise = Math.round(t.grandTotal * 100) - taxablePaise - gstPaise;
    if (![gstPaise, taxablePaise, roundingPaise].every(Number.isSafeInteger) || taxablePaise < 0) {
      throw new Error(`Invalid totals on bill ${t.billNo}`);
    }
    
    xml += `
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="Sales" ACTION="Create" OBJVIEW="Accounting Voucher View">
            <DATE>${date}</DATE>
            <VOUCHERTYPENAME>Sales</VOUCHERTYPENAME>
            <VOUCHERNUMBER>${billNo}</VOUCHERNUMBER>
            <PARTYLEDGERNAME>${partyName}</PARTYLEDGERNAME>
            <PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>${partyName}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
              <AMOUNT>${t.grandTotal.toFixed(2)}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Sales Account</LEDGERNAME>
              <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
              <AMOUNT>${(-taxablePaise / 100).toFixed(2)}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
            ${t.totalGST > 0 ? `
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>GST Output</LEDGERNAME>
              <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
              <AMOUNT>${(-gstPaise / 100).toFixed(2)}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>` : ''}
            ${roundingPaise === 0 ? '' : `
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Round Off</LEDGERNAME>
              <ISDEEMEDPOSITIVE>${roundingPaise > 0 ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>
              <AMOUNT>${(-roundingPaise / 100).toFixed(2)}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>`}
            <NARRATION>${xmlText(`IRN: ${t.irn || 'N/A'}${t.ewayBillNo ? ` | E-Way Bill: ${t.ewayBillNo}` : ''}`)}</NARRATION>
            <EINVOICEACKNO>${billNo}</EINVOICEACKNO>
            <IRN>${xmlText(t.irn || '')}</IRN>
          </VOUCHER>
        </TALLYMESSAGE>`;
  });

  xml += `
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;

  return xml;
};

/**
 * E-Invoice (GST IRN) Placeholder
 */
export const generateEInvoice = async (transaction: any): Promise<any> => {
  console.log('[E-Invoice] Generating IRN for:', transaction.billNo);
  
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        irn: `IRN-${Math.random().toString(36).toUpperCase().slice(2, 10)}`,
        qrCode: 'https://gst.gov.in/qr-code-placeholder',
        ackNo: `ACK-${Date.now()}`,
        ackDate: new Date().toISOString()
      });
    }, 200); // 200ms delay for smooth UI
  });
};

/**
 * E-Way Bill (Permit) Placeholder
 */
export const generateEWayBill = async (data: any): Promise<any> => {
  console.log('[E-Way Bill] Generating for:', data.transaction.billNo);
  
  return {
    ewayBillNo: `EWB-${Math.floor(Math.random() * 1000000000000)}`,
    validUntil: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    status: 'GENERATED'
  };
};
