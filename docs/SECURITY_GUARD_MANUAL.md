# Society360 — Security Guard User Manual

This manual provides an operational guide for gate security officers using Society360.

---

## 1. Role Overview & Purpose

The **Security Guard** role is designed for touchscreen tablets and smartphones stationed at society entrance gates.

### Permissions
- Register new visitor arrivals.
- Instant lookup of flat residents and legal owners for identity verification.
- 1-click calling to flat residents or legal owners via `tel:` dialer.
- Record visitor entry with immutable server timestamps.
- View visitors currently inside the society.
- Record visitor exit.
- Search gate entry history.

### Guard Restrictions (Strictly Enforced)
- Cannot view or edit ownership records or sale deeds.
- Cannot view or edit tenant rental agreements or financial data.
- Cannot view society expenses or financial summaries.
- Cannot access administrative settings or user accounts.

---

## 2. Guard Login & Shift Start

1. Open the Society360 URL on the gate tablet or phone.
2. Enter your assigned Guard Email/Mobile and Password.
3. Upon login, the interface immediately opens the **Security Gate Terminal** view.

---

## 3. Registering a Visitor Entry (Check-In Workflow)

1. When a visitor arrives at the gate, tap **Visitor Entry**.
2. **Select Flat**: Select Building (e.g. `Building A`) and Flat Number (e.g. `101`).
3. **Resident & Owner Information Displayed**:
   - The screen immediately displays the names and phone numbers of the **Current Resident** and **Legal Owner**.
   - Tap the **Call Resident** button to dial the occupant directly for verbal entry approval.
   - If unreachable, tap **Call Owner** to contact the owner.
   - Each call attempt is automatically recorded in the gate call log.
4. **Enter Visitor Details**:
   - Visitor Name: (e.g. `Suresh Kumar`)
   - Mobile Number: (10 digits)
   - Visitor Type: Tap `Delivery`, `Guest`, `Service`, `Cab`, or `Other`.
   - Purpose: (e.g. `Zomato delivery`, `AC repair`, `Personal visit`).
5. Tap **Record Entry**.
6. **Result**: The visitor is checked in with the current server timestamp. The visitor status becomes `INSIDE`.

---

## 4. Monitoring Visitors Currently Inside

1. Tap **Inside Visitors** tab.
2. A real-time badge shows the total number of visitors currently on the premises.
3. Each card displays:
   - Visitor Name and Mobile.
   - Destination Flat (e.g., `A-101`).
   - Visitor Type and Purpose.
   - Entry Time and Duration Elapsed.

---

## 5. Registering Visitor Exit (Check-Out Workflow)

1. When a visitor approaches the gate to leave:
2. Open the **Inside Visitors** list.
3. Use the search bar to find the visitor by name, phone number, or flat number.
4. Tap the green **Record Exit** button on their card.
5. The system records the exit timestamp and removes the visitor from the inside list.
6. The record moves to the completed gate log.

---

## 6. Daily Best Practices for Security Staff

- Keep the tablet connected to power and active WiFi/mobile data at all times.
- Always verify visitor phone numbers before allowing entry.
- When in doubt for unknown delivery personnel or service workers, call the flat occupant using the 1-click call button.
- Do not share your login credentials with other guards; every guard has an individual account.
- Log out at the end of your shift so the incoming guard can log in with their credentials.
