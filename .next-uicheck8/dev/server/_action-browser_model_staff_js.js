"use strict";
/*
 * ATTENTION: An "eval-source-map" devtool has been used.
 * This devtool is neither made for production nor for readable output files.
 * It uses "eval()" calls to create a separate source file with attached SourceMaps in the browser devtools.
 * If you are trying to read the output file, select a different devtool (https://webpack.js.org/configuration/devtool/)
 * or disable the default devtool with "devtool: false".
 * If you are looking for production-ready output files, see mode: "production" (https://webpack.js.org/configuration/mode/).
 */
exports.id = "_action-browser_model_staff_js";
exports.ids = ["_action-browser_model_staff_js"];
exports.modules = {

/***/ "(action-browser)/./model/staff.js":
/*!************************!*\
  !*** ./model/staff.js ***!
  \************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

eval("__webpack_require__.r(__webpack_exports__);\n/* harmony export */ __webpack_require__.d(__webpack_exports__, {\n/* harmony export */   \"default\": () => (__WEBPACK_DEFAULT_EXPORT__)\n/* harmony export */ });\n/* harmony import */ var mongoose__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! mongoose */ \"mongoose\");\n/* harmony import */ var mongoose__WEBPACK_IMPORTED_MODULE_0___default = /*#__PURE__*/__webpack_require__.n(mongoose__WEBPACK_IMPORTED_MODULE_0__);\n\nconst StaffSchema = new mongoose__WEBPACK_IMPORTED_MODULE_0__.Schema({\n    accountId: {\n        type: String,\n        required: true,\n        trim: true\n    },\n    branchId: {\n        type: String,\n        required: true,\n        trim: true\n    },\n    name: {\n        type: String,\n        required: true,\n        trim: true\n    },\n    phoneNumber: {\n        type: String,\n        default: \"\"\n    },\n    pin: {\n        type: String,\n        required: true\n    },\n    role: {\n        type: String,\n        default: \"cashier\"\n    }\n}, {\n    timestamps: true\n});\nStaffSchema.index({\n    accountId: 1,\n    branchId: 1,\n    role: 1\n});\n/* harmony default export */ const __WEBPACK_DEFAULT_EXPORT__ = (mongoose__WEBPACK_IMPORTED_MODULE_0__.models.Staff || (0,mongoose__WEBPACK_IMPORTED_MODULE_0__.model)(\"Staff\", StaffSchema));\n//# sourceURL=[module]\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiKGFjdGlvbi1icm93c2VyKS8uL21vZGVsL3N0YWZmLmpzIiwibWFwcGluZ3MiOiI7Ozs7OztBQUFpRDtBQUVqRCxNQUFNRyxjQUFjLElBQUlILDRDQUFNQSxDQUM1QjtJQUNFSSxXQUFXO1FBQ1RDLE1BQU1DO1FBQ05DLFVBQVU7UUFDVkMsTUFBTTtJQUNSO0lBQ0FDLFVBQVU7UUFDUkosTUFBTUM7UUFDTkMsVUFBVTtRQUNWQyxNQUFNO0lBQ1I7SUFDQUUsTUFBTTtRQUNKTCxNQUFNQztRQUNOQyxVQUFVO1FBQ1ZDLE1BQU07SUFDUjtJQUNBRyxhQUFhO1FBQ1hOLE1BQU1DO1FBQ05NLFNBQVM7SUFDWDtJQUNBQyxLQUFLO1FBQ0hSLE1BQU1DO1FBQ05DLFVBQVU7SUFDWjtJQUNBTyxNQUFNO1FBQ0pULE1BQU1DO1FBQ05NLFNBQVM7SUFDWDtBQUNGLEdBQ0E7SUFBRUcsWUFBWTtBQUFLO0FBR3JCWixZQUFZYSxLQUFLLENBQUM7SUFBRVosV0FBVztJQUFHSyxVQUFVO0lBQUdLLE1BQU07QUFBRTtBQUV2RCxpRUFBZVosNENBQU1BLENBQUNlLEtBQUssSUFBSWhCLCtDQUFLQSxDQUFDLFNBQVNFLFlBQVlBLEVBQUMiLCJzb3VyY2VzIjpbIi9ob21lL2lxYmFsL1Byb2plY3RzL3dlYi9sZXJ5bi1wb3MvbW9kZWwvc3RhZmYuanMiXSwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgU2NoZW1hLCBtb2RlbCwgbW9kZWxzIH0gZnJvbSBcIm1vbmdvb3NlXCI7XG5cbmNvbnN0IFN0YWZmU2NoZW1hID0gbmV3IFNjaGVtYShcbiAge1xuICAgIGFjY291bnRJZDoge1xuICAgICAgdHlwZTogU3RyaW5nLFxuICAgICAgcmVxdWlyZWQ6IHRydWUsXG4gICAgICB0cmltOiB0cnVlLFxuICAgIH0sXG4gICAgYnJhbmNoSWQ6IHtcbiAgICAgIHR5cGU6IFN0cmluZyxcbiAgICAgIHJlcXVpcmVkOiB0cnVlLFxuICAgICAgdHJpbTogdHJ1ZSxcbiAgICB9LFxuICAgIG5hbWU6IHtcbiAgICAgIHR5cGU6IFN0cmluZyxcbiAgICAgIHJlcXVpcmVkOiB0cnVlLFxuICAgICAgdHJpbTogdHJ1ZSxcbiAgICB9LFxuICAgIHBob25lTnVtYmVyOiB7XG4gICAgICB0eXBlOiBTdHJpbmcsXG4gICAgICBkZWZhdWx0OiBcIlwiLFxuICAgIH0sXG4gICAgcGluOiB7XG4gICAgICB0eXBlOiBTdHJpbmcsXG4gICAgICByZXF1aXJlZDogdHJ1ZSxcbiAgICB9LFxuICAgIHJvbGU6IHtcbiAgICAgIHR5cGU6IFN0cmluZyxcbiAgICAgIGRlZmF1bHQ6IFwiY2FzaGllclwiLFxuICAgIH1cbiAgfSxcbiAgeyB0aW1lc3RhbXBzOiB0cnVlIH1cbik7XG5cblN0YWZmU2NoZW1hLmluZGV4KHsgYWNjb3VudElkOiAxLCBicmFuY2hJZDogMSwgcm9sZTogMSB9KTtcblxuZXhwb3J0IGRlZmF1bHQgbW9kZWxzLlN0YWZmIHx8IG1vZGVsKFwiU3RhZmZcIiwgU3RhZmZTY2hlbWEpO1xuIl0sIm5hbWVzIjpbIlNjaGVtYSIsIm1vZGVsIiwibW9kZWxzIiwiU3RhZmZTY2hlbWEiLCJhY2NvdW50SWQiLCJ0eXBlIiwiU3RyaW5nIiwicmVxdWlyZWQiLCJ0cmltIiwiYnJhbmNoSWQiLCJuYW1lIiwicGhvbmVOdW1iZXIiLCJkZWZhdWx0IiwicGluIiwicm9sZSIsInRpbWVzdGFtcHMiLCJpbmRleCIsIlN0YWZmIl0sImlnbm9yZUxpc3QiOltdLCJzb3VyY2VSb290IjoiIn0=\n//# sourceURL=webpack-internal:///(action-browser)/./model/staff.js\n");

/***/ })

};
;