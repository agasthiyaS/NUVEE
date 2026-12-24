/**
 * NUVEE Orders — Google Apps Script Web App
 * ----------------------------------------
 * 1. Create a Google Sheet with an "Orders" tab and row 1 headers:
 *    Order ID | Customer Name | Email | Phone | Product Details | Total Amount | Order Date | Order Status
 * 2. Open Extensions -> Apps Script and paste this code into Code.gs.
 * 3. In Project Settings -> Script Properties, add:
 *    - NUVEE_WEBHOOK_SECRET = <same value as backend GOOGLE_SHEETS_SHARED_SECRET>
 *    - NUVEE_SPREADSHEET_ID = <optional Google Sheet ID if using a standalone Apps Script project>
 * 4. Run `setupOrderStatusFormatting` once from the Apps Script editor to apply
 *    automatic conditional formatting rules to Column H (H2:H, including future rows).
 * 5. Deploy -> Manage deployments -> Edit (or New deployment) -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 6. Copy the Web App URL into backend GOOGLE_SHEETS_WEBHOOK_URL.
 */

var ORDER_STATUS_RULES = [
  { status: 'Pending', bg: '#FFF2CC', text: '#7F6000' },          // Yellow
  { status: 'Confirmed', bg: '#D9EAD3', text: '#274E13' },        // Green
  { status: 'Processing', bg: '#CFE2F3', text: '#0B5394' },       // Light Blue
  { status: 'Shipped', bg: '#D9D2E9', text: '#351C75' },          // Purple
  { status: 'Out for Delivery', bg: '#FCE5CD', text: '#B45F06' }, // Orange
  { status: 'Delivered', bg: '#274E13', text: '#FFFFFF' },        // Dark Green
  { status: 'Cancelled', bg: '#F4CCCC', text: '#990000' },        // Red
  { status: 'Returned', bg: '#E6D5C3', text: '#5B3A29' },         // Brown
  { status: 'Refunded', bg: '#E5E7EB', text: '#374151' }          // Grey
];

function isValidOrderStatus(status) {
  for (var i = 0; i < ORDER_STATUS_RULES.length; i++) {
    if (ORDER_STATUS_RULES[i].status === status) {
      return true;
    }
  }
  return false;
}

function getOrdersSpreadsheet() {
  var spreadsheetId = PropertiesService.getScriptProperties().getProperty('NUVEE_SPREADSHEET_ID');
  if (spreadsheetId && spreadsheetId.trim()) {
    return SpreadsheetApp.openById(spreadsheetId.trim());
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getOrdersSheet(ss) {
  var spreadsheet = ss || getOrdersSpreadsheet();
  var sheet = spreadsheet.getSheetByName('Orders');
  if (!sheet) {
    throw new Error('Orders sheet tab not found.');
  }
  return sheet;
}

/**
 * Run once manually from the Apps Script editor.
 * Applies case-insensitive, whitespace-trimmed conditional formatting rules
 * to Column H (H2:H) on the "Orders" worksheet.
 */
function setupOrderStatusFormatting() {
  var ss = getOrdersSpreadsheet();
  if (!ss) {
    throw new Error('Could not open spreadsheet. Set NUVEE_SPREADSHEET_ID in Script Properties.');
  }
  Logger.log('Spreadsheet successfully opened: ' + ss.getName());

  var sheet = getOrdersSheet(ss);
  Logger.log('Orders sheet successfully found: ' + sheet.getName());

  var maxRows = Math.max(sheet.getMaxRows(), 2);
  var statusRange = sheet.getRange(2, 8, maxRows - 1, 1); // H2:H<maxRows>
  var targetA1 = statusRange.getA1Notation();
  Logger.log('Target range: ' + targetA1);

  // Remove any existing rules that touch Column H so nothing overrides status colours
  var existingRules = sheet.getConditionalFormatRules();
  var keptRules = existingRules.filter(function (rule) {
    return !rule.getRanges().some(function (r) {
      var startCol = r.getColumn();
      var endCol = r.getLastColumn();
      return startCol <= 8 && endCol >= 8;
    });
  });

  // Case-insensitive + trimmed matching via custom formula (e.g. =LOWER(TRIM($H2))="pending")
  var statusRules = ORDER_STATUS_RULES.map(function (item) {
    var normalized = item.status.toLowerCase();
    var formula = '=LOWER(TRIM($H2))="' + normalized + '"';
    return SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(formula)
      .setBackground(item.bg)
      .setFontColor(item.text)
      .setRanges([statusRange])
      .build();
  });

  // Place NUVEE status rules FIRST so they always take precedence
  sheet.setConditionalFormatRules(statusRules.concat(keptRules));
  SpreadsheetApp.flush();

  Logger.log('Number of conditional formatting rules added: ' + statusRules.length);
  Logger.log('Existing non-conflicting rules preserved: ' + keptRules.length);
  Logger.log('Total conditional formatting rules on Orders sheet: ' + sheet.getConditionalFormatRules().length);
}

function findOrderRow(sheet, orderId) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return -1;
  }
  var existingIds = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < existingIds.length; i++) {
    if (String(existingIds[i][0]).trim() === orderId) {
      return i + 2; // 1-indexed sheet row
    }
  }
  return -1;
}

function doPost(e) {
  try {
    var expectedSecret = PropertiesService.getScriptProperties().getProperty('NUVEE_WEBHOOK_SECRET');
    if (!expectedSecret) {
      return jsonResponse({ ok: false, error: 'Webhook secret not configured.' });
    }

    var data = JSON.parse(e.postData.contents || '{}');
    if (!data.secret || data.secret !== expectedSecret) {
      return jsonResponse({ ok: false, error: 'Unauthorized.' });
    }

    var orderId = String(data.order_id || '').trim();
    if (!orderId) {
      return jsonResponse({ ok: false, error: 'Missing order_id.' });
    }

    var action = String(data.action || 'create').trim().toLowerCase();

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var sheet = getOrdersSheet();

      if (action === 'update_status') {
        var newStatus = String(data.order_status || '').trim();
        if (!isValidOrderStatus(newStatus)) {
          return jsonResponse({ ok: false, error: 'Invalid order_status.' });
        }

        var rowToUpdate = findOrderRow(sheet, orderId);
        if (rowToUpdate === -1) {
          return jsonResponse({ ok: false, error: 'Order ID not found.' });
        }

        // Update ONLY Column H (Order Status), preserving all other columns
        sheet.getRange(rowToUpdate, 8).setValue(newStatus);
        SpreadsheetApp.flush();
        return jsonResponse({
          ok: true,
          updated: true,
          order_id: orderId,
          order_status: newStatus
        });
      }

      if (sheet.getLastRow() === 0) {
        sheet.appendRow([
          'Order ID',
          'Customer Name',
          'Email',
          'Phone',
          'Product Details',
          'Total Amount',
          'Order Date',
          'Order Status'
        ]);
      }

      // Deduplicate by Order ID in column A
      if (findOrderRow(sheet, orderId) !== -1) {
        return jsonResponse({ ok: true, duplicate: true, order_id: orderId });
      }

      sheet.appendRow([
        orderId,
        String(data.customer_name || ''),
        String(data.email || ''),
        String(data.phone || ''),
        String(data.product_details || ''),
        String(data.total_amount || ''),
        String(data.order_date || ''),
        String(data.order_status || '')
      ]);

      return jsonResponse({ ok: true, duplicate: false, order_id: orderId });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
