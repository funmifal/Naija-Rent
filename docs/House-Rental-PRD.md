# House Rental — Product Requirements Document (PRD)

## 1. Product Overview

**Product Name:** House Rental

**Product Type:** Mobile application

**Purpose:**  
House Rental helps people find available houses for rent, view property details, save properties, contact landlords or agents, and request property viewings from one mobile app.

The app also allows landlords and agents to create and manage rental property listings.

## 2. Problem

Finding a suitable house for rent can be difficult.

People may need to search through many agents, social media posts, and different property websites. Property information may also be incomplete or outdated.

Landlords and agents also need a simple way to publish available properties and manage people interested in them.

House Rental brings these activities into one platform.

## 3. Product Goals

The product should:

- Make house searching easier.
- Help users find properties based on location, price, and property features.
- Give users enough information before contacting a landlord or agent.
- Allow users to save properties they like.
- Allow users to request property viewings.
- Allow landlords and agents to manage their listings.
- Protect users' accounts and property data.
- Provide a clear and simple mobile experience.

## 4. Target Users

### 4.1 Tenant

A person looking for a house to rent.

A tenant should be able to:

- Create an account.
- Search for houses.
- Filter and sort properties.
- View property details.
- Save properties.
- Contact a landlord or agent.
- Request a viewing.
- Manage viewing requests.
- Manage their profile.

### 4.2 Landlord

A property owner who wants to rent out a house.

A landlord should be able to:

- Create an account.
- Create property listings.
- Upload property photos.
- Add property details.
- Set rental price.
- Manage listings.
- Receive viewing requests.
- Update or remove listings.
- View people interested in a property.

### 4.3 Agent

A property agent who manages rental listings for property owners.

An agent should have similar property management capabilities to a landlord.

### 4.4 Admin

A platform administrator.

The admin should be able to:

- Manage users.
- Review property listings.
- Remove inappropriate or fraudulent listings.
- Manage reported properties or users.
- View basic platform activity.

## 5. Core User Flows

### 5.1 Tenant Registration

1. User opens the app.
2. User selects Sign Up.
3. User enters required information.
4. User creates a password.
5. System validates the information.
6. Account is created.
7. User is taken to the home screen.

### 5.2 Search for a House

1. User opens Home.
2. User enters a location or searches for a property.
3. User applies filters if needed.
4. System returns matching properties.
5. User selects a property.
6. Property details are displayed.

### 5.3 Save a Property

1. User opens a property.
2. User taps the favourite icon.
3. Property is added to saved properties.
4. User can later access it from the Saved section.

### 5.4 Request a Viewing

1. User opens a property.
2. User selects Request Viewing.
3. User chooses an available date and time.
4. User submits the request.
5. Landlord or agent receives the request.
6. Landlord or agent accepts or rejects the request.
7. User sees the updated request status.

### 5.5 Create a Property Listing

1. Landlord or agent opens Add Property.
2. User uploads property photos.
3. User enters property information.
4. User enters location and rental price.
5. User submits the listing.
6. System validates the information.
7. Property is published or sent for admin review, depending on platform rules.

### 5.6 Manage a Property

Landlord or agent can:

- Edit property details.
- Update price.
- Add or remove photos.
- Mark property as available or unavailable.
- Delete a listing.
- View viewing requests.

## 6. Functional Requirements

### FR-01 Authentication

The system must allow users to:

- Sign up.
- Log in.
- Log out.
- Reset a forgotten password.
- Manage their profile.

Authentication must be secure.

#### Password-Reset Page Security Requirements:
When the client password-reset screen/interface is implemented:
1. **No Referrer Leakage:** The password-reset page must use `Referrer-Policy: no-referrer`.
2. **No Third-Party Resources:** The reset page must not load third-party analytics, trackers, marketing scripts, external fonts, or other resources that could receive the reset URL or token.
3. **No Persistent Raw-Token Storage:** The raw reset token must not be stored in `localStorage`, `sessionStorage`, unencrypted cookies, or analytics payloads.
4. **Remove Token from Visible URL:** After safely extracting the token into memory, the client must remove the token from the visible browser URL using `window.history.replaceState`.
5. **Telemetry Redaction:** Any client error monitoring or telemetry must redact reset-token query parameters and never transmit the raw token.

### FR-02 User Roles

The system must support:

- Tenant.
- Landlord.
- Agent.
- Admin.

Users must only access features allowed for their role.

### FR-03 Property Listings

A property listing should contain:

- Property title.
- Property type.
- Description.
- Rental price.
- Rental period.
- Location.
- Address or approximate location.
- Number of bedrooms.
- Number of bathrooms.
- Available amenities.
- Property photos.
- Listing status.
- Landlord or agent information.

Possible property types include:

- Apartment.
- House.
- Duplex.
- Self-contained.
- Studio.
- Room.

### FR-04 Property Search

Users must be able to search properties.

Search should support:

- Location.
- Property type.
- Price range.
- Number of bedrooms.

### FR-05 Property Filters

Users should be able to filter properties by:

- Minimum price.
- Maximum price.
- Property type.
- Bedrooms.
- Bathrooms.
- Amenities.
- Availability.

### FR-06 Property Sorting

Users should be able to sort results by options such as:

- Newest.
- Lowest price.
- Highest price.

### FR-07 Property Details

The property details screen must show:

- Property photos.
- Title.
- Price.
- Location.
- Description.
- Bedrooms.
- Bathrooms.
- Amenities.
- Availability.
- Landlord or agent information.
- Favourite button.
- Request Viewing button.

### FR-08 Favourites

Authenticated users must be able to:

- Save a property.
- Remove a property from saved properties.
- View all saved properties.

### FR-09 Viewing Requests

Tenants must be able to request property viewings.

A viewing request should contain:

- Property.
- Tenant.
- Preferred date.
- Preferred time.
- Optional message.
- Request status.

Possible statuses:

- Pending.
- Accepted.
- Rejected.
- Cancelled.
- Completed.

### FR-10 Viewing Management

Landlords and agents must be able to:

- View viewing requests.
- Accept requests.
- Reject requests.
- Update request status.

Tenants must be able to:

- View their requests.
- Cancel pending requests.
- See request status.

### FR-11 Contact

Users should be able to contact the landlord or agent about a property.

The initial version may support contact through an in-app contact action.

The system must not expose unnecessary private information.

### FR-12 Notifications

The system should notify users about important events.

Examples:

- Viewing request submitted.
- Viewing request accepted.
- Viewing request rejected.
- Viewing request cancelled.
- Property listing status changed.

### FR-13 Landlord/Agent Dashboard

Landlords and agents should have a dashboard showing:

- Number of active properties.
- Number of viewing requests.
- Recent activity.

### FR-14 Property Management

Landlords and agents must be able to:

- Create listings.
- Edit listings.
- Upload photos.
- Remove photos.
- Update prices.
- Change availability.
- Delete listings.

### FR-15 Admin Management

Admins should be able to:

- View users.
- View property listings.
- Approve or reject listings when moderation is enabled.
- Remove listings.
- Review reports.
- Suspend users when necessary.

## 7. Non-Functional Requirements

### NFR-01 Performance

The app should provide fast screen loading and smooth navigation.

API requests should return within reasonable time under normal conditions.

### NFR-02 Security

The system must:

- Hash passwords securely.
- Validate all user input.
- Protect authenticated routes.
- Enforce role-based authorization.
- Prevent users from accessing another user's private records.
- Secure API endpoints.
- Protect uploaded files.
- Never store passwords in plain text.

### NFR-03 Data Integrity

The backend must validate important operations.

Examples:

- A user cannot favourite the same property multiple times.
- A user cannot edit another user's property.
- A viewing request must belong to an existing property and tenant.
- Deleted or unavailable properties should not accept new viewing requests.

### NFR-04 Scalability

The architecture should allow the application to grow without requiring a complete rewrite.

### NFR-05 Accessibility

The mobile interface should use:

- Clear labels.
- Readable text.
- Adequate touch targets.
- Clear error messages.
- Accessible colour contrast.

## 8. Suggested Technology Stack

### Mobile

- React Native.
- Expo.
- TypeScript.

### Backend

- Node.js.
- Express.
- TypeScript.
- REST API.

### Database

- PostgreSQL.
- Prisma ORM.

### Validation

- Zod.

### Authentication

- Secure token-based authentication with access and refresh tokens.

### File Storage

Use a cloud object/image storage service such as Cloudinary or an S3-compatible provider.

### Maps

Use a map/location provider such as Google Maps.

### Payments

Flutterwave may be integrated in a later phase if the product requires application fees, rent payments, or other supported transactions.

### Development

- Antigravity.
- Git.
- GitHub.

## 9. High-Level Data Model

The main entities are expected to include:

### User

- id
- name
- email
- phone
- password hash
- role
- profile information
- createdAt
- updatedAt

### Property

- id
- owner/agent user id
- title
- description
- property type
- price
- rental period
- address
- latitude
- longitude
- bedrooms
- bathrooms
- status
- createdAt
- updatedAt

### PropertyImage

- id
- property id
- image URL
- display order
- createdAt

### Amenity

- id
- name

### PropertyAmenity

- property id
- amenity id

### Favourite

- id
- user id
- property id
- createdAt

### ViewingRequest

- id
- property id
- tenant id
- requested date
- requested time
- message
- status
- createdAt
- updatedAt

### Notification

- id
- user id
- type
- title
- message
- readAt
- createdAt

### Report

- id
- reporter id
- property id or reported user id
- reason
- description
- status
- createdAt
- updatedAt

## 10. Property Status

A property may have statuses such as:

- Draft.
- Pending Review.
- Published.
- Unavailable.
- Rented.
- Rejected.
- Archived.

Only appropriate statuses should appear in public search results.

## 11. Mobile Screens

### Public/Auth Screens

- Splash Screen.
- Welcome Screen.
- Sign Up.
- Login.
- Forgot Password.
- Reset Password.

### Tenant Screens

- Home.
- Search.
- Search Results.
- Filters.
- Property Details.
- Saved Properties.
- Viewing Requests.
- Notifications.
- Profile.
- Settings.

### Landlord/Agent Screens

- Dashboard.
- My Properties.
- Add Property.
- Edit Property.
- Property Details.
- Viewing Requests.
- Notifications.
- Profile.
- Settings.

### Admin

Admin functionality may use a separate web dashboard in a later phase rather than being part of the first mobile release.

## 12. Navigation

The tenant mobile app should use a simple bottom navigation structure.

Suggested sections:

- Home.
- Search.
- Saved.
- Requests.
- Profile.

Landlords and agents can have:

- Dashboard.
- Properties.
- Requests.
- Notifications.
- Profile.

The final navigation structure may be adjusted during UI design.

## 13. Search and Location

The application should support location-based property discovery.

Users should be able to search by:

- City.
- Area.
- Neighbourhood.
- Address.

Where map integration is enabled, users should also be able to view properties on a map.

Exact property addresses should only be displayed according to the privacy settings and business rules defined for the platform.

## 14. Error Handling

The application must show clear messages for common errors.

Examples:

- Invalid login details.
- Required field missing.
- Invalid property price.
- Image upload failed.
- Property not found.
- Viewing request unavailable.
- Network error.
- Unauthorized action.

Errors should be written in simple language.

## 15. Empty States

The app should provide useful empty states.

Examples:

**No saved properties**

> You have not saved any properties yet.

**No viewing requests**

> You do not have any viewing requests yet.

**No search results**

> We could not find properties matching your search.

**No properties listed**

> You have not listed any properties yet.

## 16. Security and Authorization Rules

The following rules are mandatory:

1. A tenant cannot create or edit another user's property.
2. A landlord or agent can only manage properties they own or are authorized to manage.
3. A user can only view and manage their own private viewing requests.
4. A user can only manage their own favourites.
5. Admin-only actions must require admin authorization.
6. Server-side authorization must be enforced even if the mobile UI hides restricted actions.
7. User input must be validated on the server.
8. Passwords must never be stored as plain text.
9. Sensitive credentials must not be committed to Git.
10. API errors must not expose sensitive internal information.

## 17. Out of Scope for MVP

The following features are not required for the first version:

- Online rent payment.
- Automatic rent collection.
- Mortgage services.
- Property sales.
- Advanced AI property recommendations.
- Video calls.
- Complex agent commission management.
- Multi-country currency support.
- Full property inspection workflow.
- Full legal agreement management.

These may be considered in future versions.

## 18. MVP Scope

The first usable version should focus on:

### Authentication

- Sign up.
- Login.
- Logout.
- Password recovery.
- Role selection.

### Tenant

- Home.
- Search.
- Filters.
- Property details.
- Favourites.
- Viewing requests.
- Profile.
- Notifications.

### Landlord/Agent

- Dashboard.
- Create property.
- Upload images.
- Edit property.
- Manage property availability.
- View viewing requests.
- Accept/reject requests.

### Backend

- Authentication API.
- User API.
- Property API.
- Search/filter API.
- Favourite API.
- Viewing request API.
- Notification API.
- Authorization.

### Database

- Users.
- Properties.
- Property images.
- Amenities.
- Favourites.
- Viewing requests.
- Notifications.

## 19. Future Enhancements

Possible future versions may include:

- Online rent payments.
- Flutterwave integration.
- In-app chat.
- Push notifications.
- Map-based property search.
- Verified landlords and agents.
- Reviews and ratings.
- Property recommendations.
- Tenant applications.
- Digital rental agreements.
- Maintenance requests.
- Property inspection scheduling.

## 20. Success Metrics

The product should track:

- Number of registered users.
- Number of active property listings.
- Number of property searches.
- Number of saved properties.
- Number of viewing requests.
- Viewing request acceptance rate.
- Number of successfully rented properties.
- Active landlords and agents.

## 21. Definition of Done

The MVP is considered complete when:

- A user can create an account and log in.
- A tenant can search and filter properties.
- A tenant can view complete property details.
- A tenant can save and remove properties.
- A tenant can request a viewing.
- A landlord/agent can create a property listing.
- A landlord/agent can upload property images.
- A landlord/agent can edit and manage their own properties.
- A landlord/agent can accept or reject viewing requests.
- Users receive important notifications.
- Authorization prevents unauthorized access.
- Input validation works on the server.
- Core API and database operations are tested.
- The mobile application can run successfully in a production-like environment.

## 22. Build Principles

Antigravity must follow these principles while building the project:

1. Read this PRD before starting implementation.
2. Do not invent requirements that are not in this PRD without clearly identifying them as proposed changes.
3. Build one feature slice at a time.
4. Keep the mobile app and backend clearly separated.
5. Use TypeScript strictly.
6. Keep business logic out of UI components where possible.
7. Validate data at API boundaries.
8. Enforce authorization on the server.
9. Write maintainable and readable code.
10. Do not leave known broken code or placeholder implementations in completed features.
11. Test important business rules.
12. Keep secrets and credentials out of source control.
13. Update documentation when architecture or behaviour changes.
14. Do not mark a feature complete until its acceptance criteria and tests pass.
15. Prefer simple solutions that satisfy the requirements over unnecessary complexity.

## 23. Initial Build Phases

### Phase 1 — Foundation

- Create project structure.
- Configure TypeScript.
- Configure linting and formatting.
- Set up Git.
- Set up environment configuration.
- Set up PostgreSQL.
- Set up Prisma.
- Create initial database schema.

### Phase 2 — Authentication

- User registration.
- Login.
- Logout.
- Password recovery.
- Role-based access.

### Phase 3 — Property Management

- Create property.
- Upload images.
- Edit property.
- Delete/archive property.
- Change property status.

### Phase 4 — Property Discovery

- Home screen.
- Search.
- Filters.
- Sorting.
- Property details.
- Favourites.

### Phase 5 — Viewing Requests

- Create viewing request.
- View requests.
- Accept/reject requests.
- Cancel requests.
- Notifications.

### Phase 6 — Testing and Security

- API tests.
- Authorization tests.
- Validation tests.
- Mobile tests.
- Error handling.
- Security review.

### Phase 7 — Production Preparation

- Production environment configuration.
- Database deployment.
- Backend deployment.
- Mobile production configuration.
- Final documentation.

## 24. Acceptance Criteria

### Property Search

**Given** a user is on the search screen  
**When** they enter a location and apply filters  
**Then** the system should return properties matching the selected criteria.

### Property Details

**Given** a property exists and is publicly available  
**When** a user opens the property  
**Then** the user should see its available photos, price, location, description, features, and availability.

### Favourite

**Given** an authenticated tenant is viewing a property  
**When** the tenant taps the favourite button  
**Then** the property should be added to the tenant's favourites.

### Viewing Request

**Given** an available property accepts viewing requests  
**When** a tenant submits a valid viewing request  
**Then** the request should be created with a Pending status and the landlord/agent should be notified.

### Property Creation

**Given** an authenticated landlord or agent  
**When** they submit valid property information  
**Then** the property should be created and associated with that user.

### Authorization

**Given** a user does not own a property  
**When** they attempt to edit or delete that property  
**Then** the API must reject the request.

## 25. Product Principle

House Rental should make renting a home **simpler, clearer, and safer** by giving tenants and property providers one place to discover and manage rental opportunities.
