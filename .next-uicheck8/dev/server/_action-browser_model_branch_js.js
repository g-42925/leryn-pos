"use strict";
/*
 * ATTENTION: An "eval-source-map" devtool has been used.
 * This devtool is neither made for production nor for readable output files.
 * It uses "eval()" calls to create a separate source file with attached SourceMaps in the browser devtools.
 * If you are trying to read the output file, select a different devtool (https://webpack.js.org/configuration/devtool/)
 * or disable the default devtool with "devtool: false".
 * If you are looking for production-ready output files, see mode: "production" (https://webpack.js.org/configuration/mode/).
 */
exports.id = "_action-browser_model_branch_js";
exports.ids = ["_action-browser_model_branch_js"];
exports.modules = {

/***/ "(action-browser)/./model/branch.js":
/*!*************************!*\
  !*** ./model/branch.js ***!
  \*************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

eval("__webpack_require__.r(__webpack_exports__);\n/* harmony export */ __webpack_require__.d(__webpack_exports__, {\n/* harmony export */   branch: () => (/* binding */ branch),\n/* harmony export */   \"default\": () => (__WEBPACK_DEFAULT_EXPORT__)\n/* harmony export */ });\n/* harmony import */ var mongoose__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! mongoose */ \"mongoose\");\n/* harmony import */ var mongoose__WEBPACK_IMPORTED_MODULE_0___default = /*#__PURE__*/__webpack_require__.n(mongoose__WEBPACK_IMPORTED_MODULE_0__);\n\nconst BranchSchema = new mongoose__WEBPACK_IMPORTED_MODULE_0__.Schema({\n    accountId: {\n        type: String,\n        required: true,\n        trim: true\n    },\n    name: {\n        type: String,\n        required: true,\n        trim: true\n    },\n    address: {\n        type: String,\n        default: \"\"\n    },\n    reserveToken: {\n        type: String,\n        default: \"\"\n    },\n    reservationOpen: {\n        type: Boolean,\n        default: true\n    }\n});\nBranchSchema.index({\n    accountId: 1,\n    name: 1\n}, {\n    unique: true\n});\nBranchSchema.index({\n    reserveToken: 1\n}, {\n    sparse: true\n});\nconst branch = mongoose__WEBPACK_IMPORTED_MODULE_0__.models.Branch || (0,mongoose__WEBPACK_IMPORTED_MODULE_0__.model)(\"Branch\", BranchSchema);\n\n/* harmony default export */ const __WEBPACK_DEFAULT_EXPORT__ = (branch);\n//# sourceURL=[module]\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiKGFjdGlvbi1icm93c2VyKS8uL21vZGVsL2JyYW5jaC5qcyIsIm1hcHBpbmdzIjoiOzs7Ozs7O0FBQWlEO0FBRWpELE1BQU1HLGVBQWUsSUFBSUgsNENBQU1BLENBQzdCO0lBQ0VJLFdBQVc7UUFDVEMsTUFBTUM7UUFDTkMsVUFBVTtRQUNWQyxNQUFNO0lBQ1I7SUFDQUMsTUFBTTtRQUNKSixNQUFNQztRQUNOQyxVQUFVO1FBQ1ZDLE1BQU07SUFDUjtJQUNBRSxTQUFTO1FBQ1BMLE1BQU1DO1FBQ05LLFNBQVM7SUFDWDtJQUNBQyxjQUFjO1FBQ1pQLE1BQU1DO1FBQ05LLFNBQVM7SUFDWDtJQUNBRSxpQkFBaUI7UUFDZlIsTUFBTVM7UUFDTkgsU0FBUztJQUNYO0FBQ0Y7QUFHRlIsYUFBYVksS0FBSyxDQUNoQjtJQUNFWCxXQUFXO0lBQ1hLLE1BQU07QUFDUixHQUNBO0lBQ0VPLFFBQVE7QUFDVjtBQUdGYixhQUFhWSxLQUFLLENBQUM7SUFBRUgsY0FBYztBQUFFLEdBQUc7SUFBRUssUUFBUTtBQUFLO0FBRXZELE1BQU1DLFNBQVNoQiw0Q0FBTUEsQ0FBQ2lCLE1BQU0sSUFBSWxCLCtDQUFLQSxDQUFDLFVBQVVFO0FBSS9DO0FBQ0QsaUVBQWVlLE1BQU1BLEVBQUMiLCJzb3VyY2VzIjpbIi9ob21lL2lxYmFsL1Byb2plY3RzL3dlYi9sZXJ5bi1wb3MvbW9kZWwvYnJhbmNoLmpzIl0sInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IFNjaGVtYSwgbW9kZWwsIG1vZGVscyB9IGZyb20gXCJtb25nb29zZVwiO1xuXG5jb25zdCBCcmFuY2hTY2hlbWEgPSBuZXcgU2NoZW1hKFxuICB7XG4gICAgYWNjb3VudElkOiB7XG4gICAgICB0eXBlOiBTdHJpbmcsXG4gICAgICByZXF1aXJlZDogdHJ1ZSxcbiAgICAgIHRyaW06IHRydWUsXG4gICAgfSxcbiAgICBuYW1lOiB7XG4gICAgICB0eXBlOiBTdHJpbmcsXG4gICAgICByZXF1aXJlZDogdHJ1ZSxcbiAgICAgIHRyaW06IHRydWUsXG4gICAgfSxcbiAgICBhZGRyZXNzOiB7XG4gICAgICB0eXBlOiBTdHJpbmcsXG4gICAgICBkZWZhdWx0OiBcIlwiLFxuICAgIH0sXG4gICAgcmVzZXJ2ZVRva2VuOiB7XG4gICAgICB0eXBlOiBTdHJpbmcsXG4gICAgICBkZWZhdWx0OiBcIlwiLFxuICAgIH0sXG4gICAgcmVzZXJ2YXRpb25PcGVuOiB7XG4gICAgICB0eXBlOiBCb29sZWFuLFxuICAgICAgZGVmYXVsdDogdHJ1ZSxcbiAgICB9XG4gIH1cbik7XG5cbkJyYW5jaFNjaGVtYS5pbmRleChcbiAge1xuICAgIGFjY291bnRJZDogMSxcbiAgICBuYW1lOiAxLFxuICB9LFxuICB7XG4gICAgdW5pcXVlOiB0cnVlLFxuICB9XG4pO1xuXG5CcmFuY2hTY2hlbWEuaW5kZXgoeyByZXNlcnZlVG9rZW46IDEgfSwgeyBzcGFyc2U6IHRydWUgfSk7XG5cbmNvbnN0IGJyYW5jaCA9IG1vZGVscy5CcmFuY2ggfHwgbW9kZWwoXCJCcmFuY2hcIiwgQnJhbmNoU2NoZW1hKTtcblxuZXhwb3J0IHtcbiAgYnJhbmNoXG59XG5leHBvcnQgZGVmYXVsdCBicmFuY2g7Il0sIm5hbWVzIjpbIlNjaGVtYSIsIm1vZGVsIiwibW9kZWxzIiwiQnJhbmNoU2NoZW1hIiwiYWNjb3VudElkIiwidHlwZSIsIlN0cmluZyIsInJlcXVpcmVkIiwidHJpbSIsIm5hbWUiLCJhZGRyZXNzIiwiZGVmYXVsdCIsInJlc2VydmVUb2tlbiIsInJlc2VydmF0aW9uT3BlbiIsIkJvb2xlYW4iLCJpbmRleCIsInVuaXF1ZSIsInNwYXJzZSIsImJyYW5jaCIsIkJyYW5jaCJdLCJpZ25vcmVMaXN0IjpbXSwic291cmNlUm9vdCI6IiJ9\n//# sourceURL=webpack-internal:///(action-browser)/./model/branch.js\n");

/***/ })

};
;